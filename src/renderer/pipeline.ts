import sharp, { type OverlayOptions } from "sharp";
import { ShotgraftError } from "../contracts/envelopes.js";
import {
	CANVAS_DIMENSIONS,
	getShotSpecErrorCode,
	MAX_OUTPUT_DIMENSION,
	type ShotSpec,
	type ShotSpecInput,
	ShotSpecSchema,
} from "../contracts/shot-spec.js";
import { MAX_ANSI_TEXT_LENGTH } from "../engine/ansi-parser.js";
import { PERSPECTIVE_QUADS, warpHomography } from "../engine/homography.js";
import {
	extractOklchPalette,
	MAX_INPUT_PIXELS,
} from "../engine/oklch-palette.js";
import {
	assertFileSizeWithinLimit,
	sanitizeSvgContent,
} from "../security/input-guard.js";
import { buildGrainSvg, clampGrainOctaves } from "../templates/backgrounds.js";
import {
	buildSceneSvg,
	computeTypographyBox,
	renderTypographyOverlay,
	type SceneSlot,
} from "../templates/index.js";
import { buildSceneSvgWithMeta } from "../templates/scene-builder.js";
import { rasterizeSvgToPng, rasterizeSvgToRgba } from "./rasterizer.js";

export interface RenderOptions {
	iconSvg?: string;
	iconBuffer?: Buffer | Uint8Array;
}

export interface RenderMockupResult {
	pngBuffer: Buffer;
	svgString: string;
	resolvedSpec: ShotSpec;
	width: number;
	height: number;
	paletteStops: string[];
	durationMs: number;
}

export type RenderMockupInput =
	| Buffer
	| Uint8Array
	| {
			ansiText: string;
	  };

export interface ComposeSlotInput {
	imageBuffer?: Buffer | Uint8Array;
	ansiText?: string;
	caption?: string;
}

const DEFAULT_DARK_STOPS = ["#0f172a", "#1e1b4b", "#4f46e5"] as const;
const DEFAULT_LIGHT_STOPS = ["#e2e8f0", "#cbd5e1", "#93c5fd"] as const;
const MAX_GRAIN_CACHE_ENTRIES = 32;
const grainTileCache = new Map<string, Buffer>();

function getGrainTileRgba(grain: ShotSpec["grain"]): Buffer | undefined {
	if (!grain.enabled || grain.opacity <= 0) return undefined;
	const octaves = clampGrainOctaves(grain.numOctaves);
	const key = `${grain.baseFrequency}:${octaves}:${grain.seed}:${grain.opacity}`;
	const cached = grainTileCache.get(key);
	if (cached) return cached;

	const { defs, body } = buildGrainSvg(grain, 128, 128);
	const tileSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
	const { pixels } = rasterizeSvgToRgba(tileSvg, { width: 128, height: 128 });

	if (grainTileCache.size >= MAX_GRAIN_CACHE_ENTRIES) {
		const oldestKey = grainTileCache.keys().next().value;
		if (oldestKey !== undefined) {
			grainTileCache.delete(oldestKey);
		}
	}
	grainTileCache.set(key, pixels);
	return pixels;
}

function applyCornerRadiusMask(
	rgba: Buffer,
	width: number,
	height: number,
	topRadius: number,
	bottomRadius: number,
): void {
	const maxR = Math.floor(Math.min(width, height) / 2);
	const tr = Math.max(0, Math.min(topRadius, maxR));
	const br = Math.max(0, Math.min(bottomRadius, maxR));

	const maskCorner = (
		x0: number,
		y0: number,
		r: number,
		cx: number,
		cy: number,
	): void => {
		if (r <= 0) return;
		for (let dy = 0; dy < r; dy++) {
			const py = y0 + dy;
			const ddy = py + 0.5 - cy;
			for (let dx = 0; dx < r; dx++) {
				const px = x0 + dx;
				const ddx = px + 0.5 - cx;
				const dist = Math.hypot(ddx, ddy) - r;
				const alphaIdx = (py * width + px) * 4 + 3;
				if (dist >= 0.5) {
					rgba[alphaIdx] = 0;
				} else if (dist > -0.5) {
					const cov = 0.5 - dist;
					rgba[alphaIdx] = Math.round((rgba[alphaIdx] ?? 0) * cov);
				}
			}
		}
	};

	maskCorner(0, 0, tr, tr, tr);
	maskCorner(width - tr, 0, tr, width - tr, tr);
	maskCorner(0, height - br, br, br, height - br);
	maskCorner(width - br, height - br, br, width - br, height - br);
}

function parseShotSpec(raw?: Partial<ShotSpecInput>): ShotSpec {
	const parsed = ShotSpecSchema.safeParse(raw ?? {});
	if (!parsed.success) {
		throw new ShotgraftError(
			getShotSpecErrorCode(parsed.error.issues),
			parsed.error.issues
				.map((i) => `${i.path.join(".")}: ${i.message}`)
				.join("; "),
		);
	}
	return parsed.data;
}

function resolveCanvasDimensions(spec: ShotSpec): {
	baseWidth: number;
	baseHeight: number;
	outWidth: number;
	outHeight: number;
} {
	let baseWidth: number;
	let baseHeight: number;
	if (spec.canvas.preset === "custom") {
		baseWidth = spec.canvas.width ?? 1600;
		baseHeight = spec.canvas.height ?? 900;
	} else {
		const dims = CANVAS_DIMENSIONS[spec.canvas.preset];
		baseWidth = dims.width;
		baseHeight = dims.height;
	}

	const outWidth = baseWidth * spec.canvas.pixelRatio;
	const outHeight = baseHeight * spec.canvas.pixelRatio;
	if (outWidth > MAX_OUTPUT_DIMENSION || outHeight > MAX_OUTPUT_DIMENSION) {
		throw new ShotgraftError(
			"PIXEL_LIMIT_EXCEEDED",
			`Output dimensions ${outWidth}x${outHeight} exceed ${MAX_OUTPUT_DIMENSION}px limit`,
			{ outWidth, outHeight, maxDimension: MAX_OUTPUT_DIMENSION },
		);
	}

	return { baseWidth, baseHeight, outWidth, outHeight };
}

function toDecodeError(err: unknown): ShotgraftError {
	if (err instanceof ShotgraftError) return err;
	const msg = err instanceof Error ? err.message : String(err);
	if (/pixel limit/i.test(msg)) {
		return new ShotgraftError("PIXEL_LIMIT_EXCEEDED", msg);
	}
	return new ShotgraftError(
		"UNSUPPORTED_FORMAT",
		`Unable to decode input image: ${msg}`,
	);
}

async function validateImageBuffer(
	raw: Buffer | Uint8Array,
	maxW: number,
	maxH: number,
): Promise<{ dataUri: string; buffer: Buffer; width: number; height: number }> {
	const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
	assertFileSizeWithinLimit(buf.byteLength);

	try {
		const instance = sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS });
		const meta = await instance.metadata();
		if (!meta.width || !meta.height) {
			throw new ShotgraftError(
				"UNSUPPORTED_FORMAT",
				"Input image lacks valid dimensions",
			);
		}
		if (meta.width * meta.height > MAX_INPUT_PIXELS) {
			throw new ShotgraftError(
				"PIXEL_LIMIT_EXCEEDED",
				`Input image (${meta.width}x${meta.height}) exceeds 64 MP limit`,
			);
		}

		const needsResize =
			meta.width > MAX_OUTPUT_DIMENSION || meta.height > MAX_OUTPUT_DIMENSION;
		if (
			!needsResize &&
			(meta.format === "png" ||
				meta.format === "jpeg" ||
				meta.format === "webp")
		) {
			return {
				dataUri: `data:image/${meta.format};base64,${buf.toString("base64")}`,
				buffer: buf,
				width: meta.width,
				height: meta.height,
			};
		}

		const { data: converted, info } = await (needsResize
			? instance.resize({
					width: maxW,
					height: maxH,
					fit: "inside",
					withoutEnlargement: true,
				})
			: instance
		)
			.png({ compressionLevel: 1 })
			.toBuffer({ resolveWithObject: true });
		return {
			dataUri: `data:image/png;base64,${converted.toString("base64")}`,
			buffer: converted,
			width: info.width,
			height: info.height,
		};
	} catch (err) {
		throw toDecodeError(err);
	}
}

async function resolveIconDataUri(
	options?: RenderOptions,
): Promise<string | undefined> {
	if (!options) return undefined;
	if (options.iconSvg !== undefined) {
		const safeSvg = sanitizeSvgContent(options.iconSvg);
		return `data:image/svg+xml;base64,${Buffer.from(safeSvg, "utf8").toString("base64")}`;
	}
	if (options.iconBuffer !== undefined) {
		const validated = await validateImageBuffer(options.iconBuffer, 128, 128);
		return validated.dataUri;
	}
	return undefined;
}

async function resolvePaletteStops(
	spec: ShotSpec,
	primaryBuffer?: Buffer,
): Promise<string[]> {
	if (
		spec.background.paletteStops &&
		spec.background.paletteStops.length >= 2
	) {
		return [...spec.background.paletteStops];
	}
	if (spec.background.preset === "auto-mesh" && primaryBuffer) {
		return await extractOklchPalette(primaryBuffer, 3);
	}
	return spec.theme === "light"
		? [...DEFAULT_LIGHT_STOPS]
		: [...DEFAULT_DARK_STOPS];
}

async function executePipeline(
	spec: ShotSpec,
	rawSlots: readonly ComposeSlotInput[],
	options?: RenderOptions,
): Promise<RenderMockupResult> {
	const t0 = performance.now();
	const { baseWidth, baseHeight, outWidth, outHeight } =
		resolveCanvasDimensions(spec);

	const iconDataUri = await resolveIconDataUri(options);
	const sceneSlots: SceneSlot[] = [];
	const slotImageBuffers: (Buffer | undefined)[] = [];
	let primaryImageBuffer: Buffer | undefined;

	for (let i = 0; i < rawSlots.length; i++) {
		const slot = rawSlots[i];
		if (!slot) continue;

		if (slot.imageBuffer !== undefined) {
			const validated = await validateImageBuffer(
				slot.imageBuffer,
				outWidth,
				outHeight,
			);
			if (!primaryImageBuffer) primaryImageBuffer = validated.buffer;
			slotImageBuffers.push(validated.buffer);
			sceneSlots.push({
				id: `slot-${i}`,
				imageDataUri: validated.dataUri,
				caption: slot.caption,
				width: validated.width,
				height: validated.height,
			});
		} else if (slot.ansiText !== undefined) {
			if (slot.ansiText.length > MAX_ANSI_TEXT_LENGTH) {
				throw new ShotgraftError(
					"VALIDATION_ERROR",
					`ansiText exceeds ${MAX_ANSI_TEXT_LENGTH} character limit`,
				);
			}
			slotImageBuffers.push(undefined);
			sceneSlots.push({
				id: `slot-${i}`,
				ansiText: slot.ansiText,
				caption: slot.caption,
			});
		} else {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Slot ${i} must provide either imageBuffer or ansiText`,
			);
		}
	}

	const hasRasterSlots = slotImageBuffers.some((b) => b !== undefined);
	const is2dPath = spec.perspective.preset === "none" && !spec.perspective.quad;
	const isHybridSlotPath =
		hasRasterSlots &&
		!(spec.layout.kind === "cascade" && sceneSlots.length > 1) &&
		(is2dPath || outWidth <= 1600);

	let fastOverlayMeta:
		| {
				overlaySvg: string;
				hasFrontOverlay: boolean;
				slotPromises: Promise<OverlayOptions | undefined>[];
		  }
		| undefined;

	if (isHybridSlotPath) {
		const metaSpec: ShotSpec = is2dPath
			? spec
			: {
					...spec,
					background: { ...spec.background, preset: "transparent" },
					grain: { ...spec.grain, enabled: false },
					typography: undefined,
				};
		const {
			svgString: overlaySvg,
			slotBoxes,
			hasFrontOverlay,
		} = buildSceneSvgWithMeta(
			{
				spec: metaSpec,
				width: baseWidth,
				height: baseHeight,
				paletteStops: [],
				slots: sceneSlots,
				iconDataUri: is2dPath ? iconDataUri : undefined,
			},
			{ layerMode: "overlay" },
		);
		const scale = spec.canvas.pixelRatio;
		const slotPromises = slotBoxes.map(async (meta) => {
			const buf = slotImageBuffers[meta.slotIndex];
			if (!buf) return undefined;
			const targetW = Math.max(1, Math.round(meta.contentBox.width * scale));
			const targetH = Math.max(1, Math.round(meta.contentBox.height * scale));
			const raw = await sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS })
				.resize(targetW, targetH, { fit: "fill" })
				.ensureAlpha()
				.raw()
				.toBuffer()
				.catch((err: unknown) => {
					throw toDecodeError(err);
				});

			const tr = Math.round(
				(meta.contentBox.topCornerRadius ?? meta.contentBox.cornerRadius) *
					scale,
			);
			const br = Math.round(
				(meta.contentBox.bottomCornerRadius ?? meta.contentBox.cornerRadius) *
					scale,
			);
			if (tr > 0 || br > 0) {
				applyCornerRadiusMask(raw, targetW, targetH, tr, br);
			}

			return {
				input: raw,
				raw: { width: targetW, height: targetH, channels: 4 as const },
				left: Math.round(meta.contentBox.x * scale),
				top: Math.round(meta.contentBox.y * scale),
			};
		});
		// A decode can fail while other steps run, or after one of them has
		// thrown, and an unhandled rejection ends the process. Nothing is
		// swallowed: Promise.all below still receives the rejection.
		for (const slot of slotPromises) slot.catch(() => undefined);
		fastOverlayMeta = { overlaySvg, hasFrontOverlay, slotPromises };
	}

	const paletteStops = await resolvePaletteStops(spec, primaryImageBuffer);

	let typographySvg: string | undefined;
	if (
		iconDataUri ||
		(spec.typography &&
			(spec.typography.badge ||
				spec.typography.title ||
				spec.typography.subtitle))
	) {
		const box = computeTypographyBox(
			spec,
			baseWidth,
			baseHeight,
			sceneSlots.length,
		);
		const renderedTypo = await renderTypographyOverlay({
			typography: spec.typography ?? { position: "top" },
			theme: spec.theme,
			width: box.width,
			height: box.height,
			iconDataUri,
			align: box.align,
		});
		if (renderedTypo) typographySvg = renderedTypo;
	}

	const sceneInput = {
		spec,
		width: baseWidth,
		height: baseHeight,
		paletteStops,
		slots: sceneSlots,
		typographySvg,
		iconDataUri,
	};
	const svgString = buildSceneSvg(sceneInput);

	let pngBuffer: Buffer;

	if (spec.perspective.preset === "none" && !spec.perspective.quad) {
		if (fastOverlayMeta) {
			const grainTile = getGrainTileRgba(spec.grain);
			const { svgString: underlaySvg } = buildSceneSvgWithMeta(
				{
					...sceneInput,
					spec: { ...spec, grain: { ...spec.grain, enabled: false } },
				},
				{
					fastRasterShadow: true,
					layerMode: "underlay",
				},
			);

			const underlayRgba = rasterizeSvgToRgba(underlaySvg, {
				width: baseWidth,
				height: baseHeight,
				fitToWidth: outWidth,
			});
			const frontOverlayRgba = fastOverlayMeta.hasFrontOverlay
				? rasterizeSvgToRgba(fastOverlayMeta.overlaySvg, {
						width: baseWidth,
						height: baseHeight,
						fitToWidth: outWidth,
					})
				: undefined;
			const resolvedSlots = await Promise.all(fastOverlayMeta.slotPromises);

			const composites: OverlayOptions[] = [
				...(grainTile !== undefined
					? [
							{
								input: grainTile,
								raw: { width: 128, height: 128, channels: 4 as const },
								tile: true,
							},
						]
					: []),
				...resolvedSlots.filter(
					(s): s is NonNullable<typeof s> => s !== undefined,
				),
				...(frontOverlayRgba !== undefined
					? [
							{
								input: frontOverlayRgba.pixels,
								raw: {
									width: frontOverlayRgba.width,
									height: frontOverlayRgba.height,
									channels: 4 as const,
								},
								left: 0,
								top: 0,
							},
						]
					: []),
			];
			pngBuffer = await sharp(underlayRgba.pixels, {
				raw: {
					width: underlayRgba.width,
					height: underlayRgba.height,
					channels: 4,
				},
			})
				.composite(composites)
				.png({ compressionLevel: 1 })
				.toBuffer();
		} else {
			const { svgString: fastSvg } = buildSceneSvgWithMeta(sceneInput, {
				fastRasterShadow: true,
			});
			pngBuffer = rasterizeSvgToPng(fastSvg, {
				width: baseWidth,
				height: baseHeight,
				fitToWidth: outWidth,
			});
		}
	} else {
		const quad =
			spec.perspective.quad ??
			(spec.perspective.preset !== "none"
				? PERSPECTIVE_QUADS[spec.perspective.preset]
				: undefined);
		if (!quad) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				"Perspective warp requires a preset or valid quad",
			);
		}

		// Background + cached grain tile at full output resolution
		const grainTile = getGrainTileRgba(spec.grain);
		const bgSpec: ShotSpec = {
			...spec,
			grain: { ...spec.grain, enabled: false },
			typography: undefined,
		};
		const bgSvg = buildSceneSvg({
			spec: bgSpec,
			width: baseWidth,
			height: baseHeight,
			paletteStops,
			slots: [],
		});
		const bgRgba = rasterizeSvgToRgba(bgSvg, {
			width: baseWidth,
			height: baseHeight,
			fitToWidth: outWidth,
		});

		// Foreground bezels on transparent background at native width up to 1600px
		const fgSpec: ShotSpec = {
			...spec,
			background: { ...spec.background, preset: "transparent" },
			grain: { ...spec.grain, enabled: false },
			typography: undefined,
		};
		const warpW = Math.min(outWidth, 1600);
		let fgPixels: Buffer;
		let fgWidth: number;
		let fgHeight: number;

		if (fastOverlayMeta && warpW === outWidth) {
			const { svgString: fgUnderlaySvg } = buildSceneSvgWithMeta(
				{
					spec: fgSpec,
					width: baseWidth,
					height: baseHeight,
					paletteStops,
					slots: sceneSlots,
				},
				{ fastRasterShadow: true, layerMode: "underlay" },
			);
			const fgUnderlayRgba = rasterizeSvgToRgba(fgUnderlaySvg, {
				width: baseWidth,
				height: baseHeight,
				fitToWidth: outWidth,
			});
			const frontOverlayRgba = fastOverlayMeta.hasFrontOverlay
				? rasterizeSvgToRgba(fastOverlayMeta.overlaySvg, {
						width: baseWidth,
						height: baseHeight,
						fitToWidth: outWidth,
					})
				: undefined;
			const resolvedSlots = await Promise.all(fastOverlayMeta.slotPromises);
			const fgComposites: OverlayOptions[] = [
				...resolvedSlots.filter(
					(s): s is NonNullable<typeof s> => s !== undefined,
				),
				...(frontOverlayRgba !== undefined
					? [
							{
								input: frontOverlayRgba.pixels,
								raw: {
									width: frontOverlayRgba.width,
									height: frontOverlayRgba.height,
									channels: 4 as const,
								},
								left: 0,
								top: 0,
							},
						]
					: []),
			];
			fgWidth = fgUnderlayRgba.width;
			fgHeight = fgUnderlayRgba.height;
			fgPixels =
				fgComposites.length > 0
					? await sharp(fgUnderlayRgba.pixels, {
							raw: { width: fgWidth, height: fgHeight, channels: 4 },
						})
							.composite(fgComposites)
							.raw()
							.toBuffer()
					: fgUnderlayRgba.pixels;
		} else {
			const { svgString: fgSvg } = buildSceneSvgWithMeta(
				{
					spec: fgSpec,
					width: baseWidth,
					height: baseHeight,
					paletteStops,
					slots: sceneSlots,
				},
				{ fastRasterShadow: true },
			);
			const fgRgba = rasterizeSvgToRgba(fgSvg, {
				width: baseWidth,
				height: baseHeight,
				fitToWidth: warpW,
			});
			fgPixels = fgRgba.pixels;
			fgWidth = fgRgba.width;
			fgHeight = fgRgba.height;
		}

		const warped = warpHomography(
			fgPixels,
			fgWidth,
			fgHeight,
			quad,
			warpW >= 1000
				? { supersample: 1, kernel: "lanczos2" }
				: { supersample: 2, kernel: "lanczos3" },
		);

		const fgScaled =
			warped.width === outWidth && warped.height === outHeight
				? warped.data
				: await sharp(warped.data, {
						raw: { width: warped.width, height: warped.height, channels: 4 },
					})
						.resize(outWidth, outHeight, { kernel: "lanczos3" })
						.raw()
						.toBuffer();

		const composites: OverlayOptions[] = [
			...(grainTile !== undefined
				? [
						{
							input: grainTile,
							raw: { width: 128, height: 128, channels: 4 as const },
							tile: true,
						},
					]
				: []),
			{
				input: fgScaled,
				raw: { width: outWidth, height: outHeight, channels: 4 },
				left: 0,
				top: 0,
			},
		];

		if (typographySvg) {
			const box = computeTypographyBox(
				spec,
				baseWidth,
				baseHeight,
				sceneSlots.length,
			);
			const scale = spec.canvas.pixelRatio;
			const typoPng = rasterizeSvgToPng(typographySvg, {
				width: box.width,
				height: box.height,
				fitToWidth: box.width * scale,
			});
			composites.push({
				input: typoPng,
				left: Math.round(box.x * scale),
				top: Math.round(box.y * scale),
			});
		}

		pngBuffer = await sharp(bgRgba.pixels, {
			raw: { width: bgRgba.width, height: bgRgba.height, channels: 4 },
		})
			.composite(composites)
			.png({ compressionLevel: 1 })
			.toBuffer();
	}

	const durationMs = Number((performance.now() - t0).toFixed(2));
	return {
		pngBuffer,
		svgString,
		resolvedSpec: spec,
		width: outWidth,
		height: outHeight,
		paletteStops,
		durationMs,
	};
}

export async function renderMockup(
	input: RenderMockupInput,
	shotSpec?: Partial<ShotSpecInput>,
	options?: RenderOptions,
): Promise<RenderMockupResult> {
	const spec = parseShotSpec(shotSpec);
	const slot: ComposeSlotInput =
		input instanceof Uint8Array || Buffer.isBuffer(input)
			? { imageBuffer: input }
			: { ansiText: input.ansiText };
	return executePipeline(spec, [slot], options);
}

export async function composeMockup(
	inputs: readonly ComposeSlotInput[],
	shotSpec?: Partial<ShotSpecInput>,
	options?: RenderOptions,
): Promise<RenderMockupResult> {
	if (inputs.length < 1 || inputs.length > 4) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`composeMockup requires 1 to 4 inputs, received ${inputs.length}`,
			{ count: inputs.length },
		);
	}

	const mergedSpec: Partial<ShotSpecInput> = {
		...shotSpec,
		layout: {
			kind: shotSpec?.layout?.kind ?? "side-by-side",
			gap: shotSpec?.layout?.gap ?? 32,
			columns: shotSpec?.layout?.columns,
		},
	};
	const spec = parseShotSpec(mergedSpec);
	return executePipeline(spec, inputs, options);
}

export async function renderHeroBanner(
	shotSpec: Partial<ShotSpecInput>,
	options?: RenderOptions,
): Promise<RenderMockupResult> {
	const mergedSpec: Partial<ShotSpecInput> = {
		...shotSpec,
		canvas: {
			preset: shotSpec.canvas?.preset ?? "readme-hero",
			width: shotSpec.canvas?.width,
			height: shotSpec.canvas?.height,
			padding: shotSpec.canvas?.padding ?? 64,
			pixelRatio: shotSpec.canvas?.pixelRatio ?? 1,
		},
		layout: {
			kind: shotSpec.layout?.kind ?? "hero-banner",
			gap: shotSpec.layout?.gap ?? 32,
			columns: shotSpec.layout?.columns,
		},
	};
	const spec = parseShotSpec(mergedSpec);
	return executePipeline(spec, [], options);
}
