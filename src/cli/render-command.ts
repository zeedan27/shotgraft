import path from "node:path";
import { ShotgraftError } from "../contracts/envelopes.js";
import {
	BACKGROUND_PRESETS,
	type BackgroundPreset,
	CANVAS_PRESETS,
	type CanvasPreset,
	FRAME_STYLES,
	type FrameStyle,
	LAYOUT_KINDS,
	type LayoutKind,
	PERSPECTIVE_PRESETS,
	type PerspectivePreset,
	type ShotSpec,
	type ShotSpecInput,
} from "../contracts/shot-spec.js";
import {
	type ComposeSlotInput,
	canonicalizeShotSpecJson,
	composeMockup,
	type RenderOptions,
	renderDarkLightPair,
	renderHeroBanner,
	renderMockup,
} from "../index.js";
import {
	assertNoExternalResources,
	readContainedFile,
	readShotSpecSidecar,
	resolveContainedPath,
	writeFileAtomic,
} from "../security/index.js";

export interface RenderCommandOptions {
	out?: string;
	frame?: string;
	bg?: string;
	canvas?: string;
	perspective?: string;
	layout?: string;
	theme?: string;
	padding?: string;
	title?: string;
	url?: string;
	darkLight?: boolean;
	sidecar?: boolean;
	json?: boolean;
}

export interface RenderCommandResult {
	outputPath?: string;
	darkPath?: string;
	lightPath?: string;
	sidecarPath?: string;
	pictureMarkdown?: string;
	width: number;
	height: number;
	paletteStops: string[];
	durationMs: number;
}

function assertEnum<T extends string>(
	value: string | undefined,
	allowed: readonly T[],
	flagName: string,
): T | undefined {
	if (value === undefined) return undefined;
	if (!(allowed as readonly string[]).includes(value)) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Invalid --${flagName} "${value}". Allowed: ${allowed.join(", ")}`,
			{ flag: flagName, value },
		);
	}
	return value as T;
}

function parsePadding(raw: string | undefined): number | undefined {
	if (raw === undefined) return undefined;
	if (!/^\d+$/.test(raw.trim())) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Invalid --padding "${raw}". Expected integer from 0 to 320`,
			{ flag: "padding", value: raw },
		);
	}
	const n = Number(raw);
	if (!Number.isInteger(n) || n < 0 || n > 320) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Invalid --padding "${raw}". Expected integer from 0 to 320`,
			{ flag: "padding", value: raw },
		);
	}
	return n;
}

function toPosixRelative(workspaceRoot: string, absPath: string): string {
	return path.relative(workspaceRoot, absPath).split(path.sep).join("/");
}

function deriveSidecarRelPath(outputPath: string): string {
	return /\.png$/i.test(outputPath)
		? outputPath.replace(/\.png$/i, ".shotspec.json")
		: `${outputPath}.shotspec.json`;
}

function deriveDarkLightPaths(outputPath: string): {
	darkRel: string;
	lightRel: string;
	sidecarRel: string;
} {
	const stem = outputPath.replace(/\.png$/i, "");
	return {
		darkRel: `${stem}-dark.png`,
		lightRel: `${stem}-light.png`,
		sidecarRel: `${stem}.shotspec.json`,
	};
}

function loadIconFromSpec(
	iconPath: string | undefined,
	workspaceRoot: string,
): RenderOptions {
	if (!iconPath) return {};
	assertNoExternalResources(iconPath);
	const buf = readContainedFile(workspaceRoot, iconPath);
	if (/\.svg$/i.test(iconPath)) {
		return { iconSvg: buf.toString("utf8") };
	}
	return { iconBuffer: buf };
}

export async function executeRenderCommand(
	inputs: readonly string[],
	opts: RenderCommandOptions,
	workspaceRoot: string,
): Promise<RenderCommandResult> {
	if (inputs.length === 0) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"At least one input file or .shotspec.json sidecar is required",
		);
	}
	if (inputs.length > 4) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`At most 4 input files are supported, received ${inputs.length}`,
		);
	}

	const frame = assertEnum<FrameStyle>(opts.frame, FRAME_STYLES, "frame");
	const bg = assertEnum<BackgroundPreset>(opts.bg, BACKGROUND_PRESETS, "bg");
	const canvas = assertEnum<CanvasPreset>(
		opts.canvas,
		CANVAS_PRESETS,
		"canvas",
	);
	const perspective = assertEnum<PerspectivePreset>(
		opts.perspective,
		PERSPECTIVE_PRESETS,
		"perspective",
	);
	const layout = assertEnum<LayoutKind>(opts.layout, LAYOUT_KINDS, "layout");
	const theme = assertEnum<"dark" | "light">(
		opts.theme,
		["dark", "light"] as const,
		"theme",
	);
	const padding = parsePadding(opts.padding);

	for (const input of inputs) {
		assertNoExternalResources(input);
	}
	if (opts.out !== undefined) {
		assertNoExternalResources(opts.out);
	}

	const firstInput = inputs[0] ?? "";
	const outRel =
		opts.out ??
		(inputs.length === 1
			? `${firstInput.replace(/\.[^.]+$/, "")}-shotgraft.png`
			: "shotgraft-composed.png");

	// Sidecar replay mode
	if (inputs.length === 1 && /\.shotspec\.json$/i.test(firstInput)) {
		if (opts.darkLight) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				"--dark-light is not supported when replaying a .shotspec.json sidecar",
			);
		}
		const absOut = resolveContainedPath(workspaceRoot, outRel);
		const absSidecar = opts.sidecar
			? resolveContainedPath(workspaceRoot, deriveSidecarRelPath(outRel))
			: undefined;
		const sidecar = readShotSpecSidecar(workspaceRoot, firstInput);
		const overrideSpec: ShotSpecInput = {
			...sidecar,
			theme: theme ?? sidecar.theme,
			canvas: {
				...sidecar.canvas,
				preset: canvas ?? sidecar.canvas.preset,
				padding: padding ?? sidecar.canvas.padding,
			},
			layout: {
				...sidecar.layout,
				kind: layout ?? sidecar.layout.kind,
			},
			frame: {
				...sidecar.frame,
				style: frame ?? sidecar.frame.style,
				title: opts.title ?? sidecar.frame.title,
				url: opts.url ?? sidecar.frame.url,
			},
			background: {
				...sidecar.background,
				preset: bg ?? sidecar.background.preset,
			},
			perspective: {
				...sidecar.perspective,
				preset: perspective ?? sidecar.perspective.preset,
			},
		};

		if (sidecar.typography?.iconPath !== undefined) {
			assertNoExternalResources(sidecar.typography.iconPath);
			resolveContainedPath(workspaceRoot, sidecar.typography.iconPath);
		}
		const sidecarInputs = sidecar.inputs ?? [];
		for (const item of sidecarInputs) {
			if (item.kind === "image") {
				if (!item.path) {
					throw new ShotgraftError(
						"VALIDATION_ERROR",
						"Sidecar image input is missing path",
					);
				}
				assertNoExternalResources(item.path);
				resolveContainedPath(workspaceRoot, item.path);
			}
		}

		const renderOpts = loadIconFromSpec(
			sidecar.typography?.iconPath,
			workspaceRoot,
		);
		const slots: ComposeSlotInput[] = sidecarInputs.map((item) => {
			if (item.kind === "image") {
				return {
					imageBuffer: readContainedFile(workspaceRoot, item.path ?? ""),
					caption: item.caption,
				};
			}
			return {
				ansiText: item.text ?? "",
				caption: item.caption,
			};
		});

		const res =
			slots.length === 0
				? await renderHeroBanner(overrideSpec, renderOpts)
				: slots.length === 1
					? await renderMockup(
							slots[0]?.imageBuffer ?? { ansiText: slots[0]?.ansiText ?? "" },
							overrideSpec,
							renderOpts,
						)
					: await composeMockup(slots, overrideSpec, renderOpts);

		writeFileAtomic(absOut, res.pngBuffer);

		let sidecarPath: string | undefined;
		if (absSidecar) {
			writeFileAtomic(
				absSidecar,
				canonicalizeShotSpecJson({
					...res.resolvedSpec,
					inputs: sidecar.inputs,
				}),
			);
			sidecarPath = toPosixRelative(workspaceRoot, absSidecar);
		}

		return {
			outputPath: toPosixRelative(workspaceRoot, absOut),
			sidecarPath,
			width: res.width,
			height: res.height,
			paletteStops: res.paletteStops,
			durationMs: res.durationMs,
		};
	}

	const specPatch: Partial<ShotSpecInput> = {
		theme,
		canvas:
			canvas !== undefined || padding !== undefined
				? {
						preset: canvas ?? "readme-preview",
						padding: padding ?? 64,
					}
				: undefined,
		layout: layout !== undefined ? { kind: layout } : undefined,
		frame:
			frame !== undefined || opts.title !== undefined || opts.url !== undefined
				? {
						style: frame ?? "macos-dark",
						title: opts.title,
						url: opts.url,
					}
				: undefined,
		background: bg !== undefined ? { preset: bg } : undefined,
		perspective:
			perspective !== undefined ? { preset: perspective } : undefined,
	};

	const sidecarInputs: ShotSpec["inputs"] = inputs.map((p) => ({
		kind: "image",
		path: p,
	}));

	// Dark/light pair mode (single input)
	if (opts.darkLight) {
		if (inputs.length !== 1) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				"--dark-light requires a single input image",
			);
		}
		resolveContainedPath(workspaceRoot, outRel);
		const { darkRel, lightRel, sidecarRel } = deriveDarkLightPaths(outRel);
		const absDark = resolveContainedPath(workspaceRoot, darkRel);
		const absLight = resolveContainedPath(workspaceRoot, lightRel);
		const absSidecar = resolveContainedPath(workspaceRoot, sidecarRel);
		resolveContainedPath(workspaceRoot, firstInput);

		const buf = readContainedFile(workspaceRoot, firstInput);

		const darkSrc = toPosixRelative(workspaceRoot, absDark);
		const lightSrc = toPosixRelative(workspaceRoot, absLight);

		const pair = await renderDarkLightPair(
			buf,
			{
				darkSrc,
				lightSrc,
				alt: opts.title ?? path.basename(firstInput, path.extname(firstInput)),
			},
			specPatch,
		);

		writeFileAtomic(absDark, pair.dark.pngBuffer);
		writeFileAtomic(absLight, pair.light.pngBuffer);
		writeFileAtomic(
			absSidecar,
			canonicalizeShotSpecJson({
				...pair.dark.resolvedSpec,
				inputs: sidecarInputs,
			}),
		);

		return {
			darkPath: darkSrc,
			lightPath: lightSrc,
			sidecarPath: toPosixRelative(workspaceRoot, absSidecar),
			pictureMarkdown: pair.pictureMarkdown,
			width: pair.dark.width,
			height: pair.dark.height,
			paletteStops: pair.dark.paletteStops,
			durationMs: Number(
				(pair.dark.durationMs + pair.light.durationMs).toFixed(2),
			),
		};
	}

	// Standard single or multi-image render
	const absOut = resolveContainedPath(workspaceRoot, outRel);
	const absSidecar = opts.sidecar
		? resolveContainedPath(workspaceRoot, deriveSidecarRelPath(outRel))
		: undefined;
	for (const p of inputs) {
		resolveContainedPath(workspaceRoot, p);
	}

	const buffers = inputs.map((p) => readContainedFile(workspaceRoot, p));
	const res =
		buffers.length === 1
			? await renderMockup(buffers[0] ?? Buffer.alloc(0), specPatch)
			: await composeMockup(
					buffers.map((b) => ({ imageBuffer: b })),
					specPatch,
				);

	writeFileAtomic(absOut, res.pngBuffer);

	let sidecarPath: string | undefined;
	if (absSidecar) {
		writeFileAtomic(
			absSidecar,
			canonicalizeShotSpecJson({
				...res.resolvedSpec,
				inputs: sidecarInputs,
			}),
		);
		sidecarPath = toPosixRelative(workspaceRoot, absSidecar);
	}

	return {
		outputPath: toPosixRelative(workspaceRoot, absOut),
		sidecarPath,
		width: res.width,
		height: res.height,
		paletteStops: res.paletteStops,
		durationMs: res.durationMs,
	};
}
