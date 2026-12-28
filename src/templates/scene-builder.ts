import { ShotgraftError } from "../contracts/envelopes.js";
import { MAX_OUTPUT_DIMENSION, type ShotSpec } from "../contracts/shot-spec.js";
import { escapeXml } from "../security/input-guard.js";
import {
	buildBackgroundSvg,
	buildGrainSvg,
	buildShadowDef,
} from "./backgrounds.js";
import {
	renderDesktopBezel,
	sanitizeSvgId,
	validateDataImageUri,
} from "./bezels-desktop.js";
import {
	renderTerminalMobileBezel,
	type TerminalMobileFrameStyle,
} from "./bezels-terminal-mobile.js";
import type {
	BezelContentBox,
	BezelRenderInput,
	BezelRenderOutput,
	ResolvedSceneInput,
	SceneSlot,
} from "./types.js";

export type SceneLayerMode = "full" | "underlay" | "overlay";

export interface SceneRenderMetaOptions {
	fastRasterShadow?: boolean;
	layerMode?: SceneLayerMode;
}

export interface SlotBoxMeta {
	slotIndex: number;
	contentBox: BezelContentBox;
}

export interface SceneSvgMetaResult {
	svgString: string;
	slotBoxes: SlotBoxMeta[];
	hasFrontOverlay: boolean;
}

function isTerminalMobileStyle(
	style: BezelRenderInput["frame"]["style"],
): style is TerminalMobileFrameStyle {
	return (
		style === "terminal-ghostty" ||
		style === "terminal-macos" ||
		style === "phone-pro" ||
		style === "android-pixel" ||
		style === "tablet"
	);
}

export function renderBezel(input: BezelRenderInput): BezelRenderOutput {
	if (isTerminalMobileStyle(input.frame.style)) {
		return renderTerminalMobileBezel({
			...input,
			frame: { ...input.frame, style: input.frame.style },
		});
	}
	return renderDesktopBezel({
		...input,
		frame: { ...input.frame, style: input.frame.style },
	});
}

export interface TypographyBox {
	x: number;
	y: number;
	width: number;
	height: number;
	align: "left" | "center";
}

/** Preferred per-card cascade offset, as a share of the usable area on each axis. */
const CASCADE_OFFSET_RATIO = 0.14;
/** Largest offset, as a share of the smallest fitted card, so neighbors overlap. */
const CASCADE_MAX_STEP_PER_CARD = 0.6;
/** The offset never drops below this share of the area, up to the pixel caps. */
const CASCADE_FLOOR_RATIO = 0.08;
const CASCADE_FLOOR_MAX_X = 64;
const CASCADE_FLOOR_MAX_Y = 48;
const CASCADE_MIN_CARD_WIDTH = 120;
const CASCADE_MIN_CARD_HEIGHT = 100;

interface SlotRect {
	x: number;
	y: number;
	width: number;
	height: number;
}

const DANGEROUS_OVERLAY_PATTERNS: readonly {
	pattern: RegExp;
	reason: string;
}[] = [
	{ pattern: /<!DOCTYPE\b/i, reason: "DOCTYPE declarations are blocked" },
	{ pattern: /<!ENTITY\b/i, reason: "ENTITY declarations are blocked" },
	{ pattern: /<script\b/i, reason: "script elements are blocked" },
	{
		pattern: /<foreignObject\b/i,
		reason: "foreignObject elements are blocked",
	},
	{ pattern: /\bon[a-z]+\s*=/i, reason: "inline event handlers are blocked" },
	{ pattern: /javascript\s*:/i, reason: "javascript: URIs are blocked" },
	{ pattern: /@import\b/i, reason: "CSS @import rules are blocked" },
	{
		pattern:
			/\b(?:xlink:)?href\s*=\s*(?:["']\s*(?!#|data:image\/(?:png|jpeg|webp|svg\+xml);base64,)|(?![\s"'])(?!#|data:image\/(?:png|jpeg|webp|svg\+xml);base64,))/i,
		reason: "external or non-fragment href references are blocked",
	},
	{
		pattern:
			/\burl\(\s*(?:["']\s*(?!#|data:image\/(?:png|jpeg|webp|svg\+xml);base64,)|(?![\s"'])(?!#|data:image\/(?:png|jpeg|webp|svg\+xml);base64,))/i,
		reason: "external or non-fragment url() references are blocked",
	},
	{
		pattern:
			/<(?:animate|set)\b[^>]*\battributeName\s*=\s*["'](?:xlink:)?href["']/i,
		reason: "SMIL href animation is blocked",
	},
];

const EXTERNAL_URI_IN_SVG_PATTERN = /(https?|ftp|file):\/\//i;

function decodeSvgForInspection(svgText: string): string {
	return svgText
		.replace(/&#x([0-9a-fA-F]+);?/g, (_, hex: string) => {
			const code = Number.parseInt(hex, 16);
			return Number.isFinite(code) && code > 0 && code <= 0x10ffff
				? String.fromCodePoint(code)
				: "";
		})
		.replace(/&#(\d+);?/g, (_, dec: string) => {
			const code = Number.parseInt(dec, 10);
			return Number.isFinite(code) && code > 0 && code <= 0x10ffff
				? String.fromCodePoint(code)
				: "";
		})
		.replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) => {
			const code = Number.parseInt(hex, 16);
			return Number.isFinite(code) && code > 0 && code <= 0x10ffff
				? String.fromCodePoint(code)
				: "";
		});
}

function assertValidCanvasDimensions(width: number, height: number): void {
	if (
		!Number.isFinite(width) ||
		!Number.isFinite(height) ||
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width <= 0 ||
		height <= 0
	) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"Scene width and height must be positive integers",
			{ width, height },
		);
	}

	if (width > MAX_OUTPUT_DIMENSION || height > MAX_OUTPUT_DIMENSION) {
		throw new ShotgraftError(
			"PIXEL_LIMIT_EXCEEDED",
			`Scene dimensions ${width}x${height} exceed ${MAX_OUTPUT_DIMENSION}px maximum`,
			{ width, height, maxDimension: MAX_OUTPUT_DIMENSION },
		);
	}
}

function validateAndExtractOverlayInner(svgFragment: string): {
	inner: string;
	viewBoxAttr: string;
} {
	const inspected = decodeSvgForInspection(svgFragment);

	for (const { pattern, reason } of DANGEROUS_OVERLAY_PATTERNS) {
		if (pattern.test(svgFragment) || pattern.test(inspected)) {
			throw new ShotgraftError(
				"EXTERNAL_RESOURCE_BLOCKED",
				`Unsafe typography SVG rejected: ${reason}`,
			);
		}
	}

	const withoutStdXmlns = inspected.replace(
		/\bxmlns(?::[a-z0-9_-]+)?\s*=\s*["']http:\/\/www\.w3\.org\/[^"']*["']/gi,
		"",
	);
	if (EXTERNAL_URI_IN_SVG_PATTERN.test(withoutStdXmlns)) {
		throw new ShotgraftError(
			"EXTERNAL_RESOURCE_BLOCKED",
			"Unsafe typography SVG rejected: external URI references are blocked",
		);
	}

	const openMatch = /^\s*<svg\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/i.exec(
		svgFragment,
	);
	if (!openMatch) {
		return { inner: svgFragment, viewBoxAttr: "" };
	}

	const attrs = openMatch[1] ?? "";
	const vbMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(attrs);
	const viewBoxAttr = vbMatch?.[1] ? ` viewBox="${escapeXml(vbMatch[1])}"` : "";

	const afterOpen = svgFragment.slice(openMatch[0].length);
	const closeIdx = afterOpen.toLowerCase().lastIndexOf("</svg>");
	const inner = closeIdx >= 0 ? afterOpen.slice(0, closeIdx) : afterOpen;
	return { inner, viewBoxAttr };
}

function hasTypographyContent(spec: ShotSpec, iconDataUri?: string): boolean {
	const t = spec.typography;
	if (!t && !iconDataUri) return false;
	return Boolean(t?.badge || t?.title || t?.subtitle || iconDataUri);
}

export function computeTypographyBox(
	spec: ShotSpec,
	width: number,
	height: number,
	slotCount: number,
): TypographyBox {
	const pad = spec.canvas.padding;
	const innerW = Math.max(120, width - pad * 2);
	const innerH = Math.max(120, height - pad * 2);
	const pos = spec.typography?.position ?? "top";

	if (spec.layout.kind === "hero-banner" && slotCount === 0) {
		return {
			x: pad,
			y: pad,
			width: innerW,
			height: innerH,
			align: pos === "left" ? "left" : "center",
		};
	}

	if (pos === "left") {
		const boxW = Math.max(200, Math.round(innerW * 0.38));
		return {
			x: pad,
			y: pad,
			width: boxW,
			height: innerH,
			align: "left",
		};
	}

	const headerH = Math.min(Math.max(120, Math.round(innerH * 0.24)), 220);
	if (pos === "bottom") {
		return {
			x: pad,
			y: height - pad - headerH,
			width: innerW,
			height: headerH,
			align: "center",
		};
	}

	return {
		x: pad,
		y: pad,
		width: innerW,
		height: headerH,
		align: "center",
	};
}

function computeContentArea(
	spec: ShotSpec,
	width: number,
	height: number,
	slotCount: number,
	hasTypo: boolean,
): SlotRect {
	const pad = spec.canvas.padding;
	const gap = spec.layout.gap;
	let x = pad;
	let y = pad;
	let w = Math.max(120, width - pad * 2);
	let h = Math.max(120, height - pad * 2);

	if (hasTypo && slotCount > 0) {
		const box = computeTypographyBox(spec, width, height, slotCount);
		const pos = spec.typography?.position ?? "top";
		if (pos === "left") {
			x = box.x + box.width + gap;
			w = Math.max(120, width - pad - x);
		} else if (pos === "bottom") {
			h = Math.max(120, box.y - gap - pad);
		} else {
			y = box.y + box.height + gap;
			h = Math.max(120, height - pad - y);
		}
	}

	return { x, y, width: w, height: h };
}

function cascadeStep(
	areaSize: number,
	minCardSize: number,
	floorMax: number,
	count: number,
	fittedSizes: number[],
): number {
	const floor = Math.min(floorMax, areaSize * CASCADE_FLOOR_RATIO);
	const target = areaSize * CASCADE_OFFSET_RATIO;
	const room = (areaSize - minCardSize) / (count - 1);
	// With no image dimensions, Math.min() is Infinity and adds no bound.
	const overlap = CASCADE_MAX_STEP_PER_CARD * Math.min(...fittedSizes);
	return Math.round(Math.max(floor, Math.min(target, room, overlap)));
}

function computeCascadeRects(area: SlotRect, slots: SceneSlot[]): SlotRect[] {
	const count = slots.length;
	const cardWidth = (step: number) =>
		Math.max(CASCADE_MIN_CARD_WIDTH, area.width - step * (count - 1));
	const cardHeight = (step: number) =>
		Math.max(CASCADE_MIN_CARD_HEIGHT, area.height - step * (count - 1));

	// Image aspect ratios are fitted into the card the preferred offset would give.
	const targetW = cardWidth(area.width * CASCADE_OFFSET_RATIO);
	const targetH = cardHeight(area.height * CASCADE_OFFSET_RATIO);
	const aspects = slots.flatMap(({ width, height }) =>
		width !== undefined && height !== undefined && width > 0 && height > 0
			? [width / height]
			: [],
	);

	const stepX = cascadeStep(
		area.width,
		CASCADE_MIN_CARD_WIDTH,
		CASCADE_FLOOR_MAX_X,
		count,
		aspects.map((aspect) => Math.min(targetW, targetH * aspect)),
	);
	const stepY = cascadeStep(
		area.height,
		CASCADE_MIN_CARD_HEIGHT,
		CASCADE_FLOOR_MAX_Y,
		count,
		aspects.map((aspect) => Math.min(targetH, targetW / aspect)),
	);
	const width = cardWidth(stepX);
	const height = cardHeight(stepY);
	return Array.from({ length: count }, (_, idx) => ({
		x: area.x + idx * stepX,
		y: area.y + idx * stepY,
		width,
		height,
	}));
}

function computeSlotRects(
	spec: ShotSpec,
	area: SlotRect,
	slots: SceneSlot[],
): SlotRect[] {
	const slotCount = slots.length;
	if (slotCount <= 0) return [];
	const gap = spec.layout.gap;
	const kind = spec.layout.kind;

	if (kind === "single" || kind === "hero-banner" || slotCount === 1) {
		return [{ ...area }];
	}

	if (kind === "side-by-side") {
		const count = Math.min(slotCount, 4);
		const colW = Math.max(
			80,
			Math.floor((area.width - gap * (count - 1)) / count),
		);
		return Array.from({ length: count }, (_, idx) => ({
			x: area.x + idx * (colW + gap),
			y: area.y,
			width: colW,
			height: area.height,
		}));
	}

	if (kind === "cascade") {
		return computeCascadeRects(area, slots.slice(0, 4));
	}

	// bento-grid
	const count = Math.min(slotCount, 4);
	if (count === 3 && (spec.layout.columns ?? 2) === 2) {
		const leftW = Math.max(100, Math.floor((area.width - gap) * 0.56));
		const rightW = Math.max(100, area.width - gap - leftW);
		const rightH = Math.max(80, Math.floor((area.height - gap) / 2));
		return [
			{ x: area.x, y: area.y, width: leftW, height: area.height },
			{
				x: area.x + leftW + gap,
				y: area.y,
				width: rightW,
				height: rightH,
			},
			{
				x: area.x + leftW + gap,
				y: area.y + rightH + gap,
				width: rightW,
				height: area.height - rightH - gap,
			},
		];
	}

	const cols = Math.min(spec.layout.columns ?? 2, count);
	const rows = Math.ceil(count / cols);
	const cellW = Math.max(
		80,
		Math.floor((area.width - gap * (cols - 1)) / cols),
	);
	const cellH = Math.max(
		80,
		Math.floor((area.height - gap * (rows - 1)) / rows),
	);

	return Array.from({ length: count }, (_, idx) => {
		const col = idx % cols;
		const row = Math.floor(idx / cols);
		return {
			x: area.x + col * (cellW + gap),
			y: area.y + row * (cellH + gap),
			width: cellW,
			height: cellH,
		};
	});
}

function renderFallbackHeroTypography(
	spec: ShotSpec,
	box: TypographyBox,
): string {
	const t = spec.typography;
	if (!t || (!t.badge && !t.title && !t.subtitle)) return "";

	const isDark = spec.theme === "dark";
	const titleColor = isDark ? "#f8fafc" : "#0f172a";
	const subtitleColor = isDark ? "#cbd5e1" : "#475569";
	const badgeFill = isDark ? "#312e81" : "#e0e7ff";
	const badgeText = isDark ? "#c7d2fe" : "#3730a3";

	const isLeft = box.align === "left";
	const textX = isLeft ? box.x : box.x + Math.round(box.width / 2);
	const anchor = isLeft ? "start" : "middle";
	const centerY = box.y + Math.round(box.height / 2);

	const parts: string[] = [];
	if (t.badge) {
		const badgeW = Math.min(box.width, Math.max(88, t.badge.length * 10 + 28));
		const badgeX = isLeft ? textX : textX - Math.round(badgeW / 2);
		const badgeY = centerY - 68;
		parts.push(
			`<rect x="${badgeX}" y="${badgeY}" width="${badgeW}" height="28" rx="14" fill="${badgeFill}"/>` +
				`<text x="${badgeX + Math.round(badgeW / 2)}" y="${badgeY + 19}" fill="${badgeText}" font-family="Inter, sans-serif" font-size="13" font-weight="600" text-anchor="middle">${escapeXml(t.badge)}</text>`,
		);
	}
	if (t.title) {
		const titleY = t.badge ? centerY - 4 : centerY - 12;
		parts.push(
			`<text x="${textX}" y="${titleY}" fill="${titleColor}" font-family="Inter, sans-serif" font-size="44" font-weight="600" text-anchor="${anchor}">${escapeXml(t.title)}</text>`,
		);
	}
	if (t.subtitle) {
		const subY = centerY + (t.title ? 34 : 8);
		parts.push(
			`<text x="${textX}" y="${subY}" fill="${subtitleColor}" font-family="Inter, sans-serif" font-size="20" font-weight="400" text-anchor="${anchor}">${escapeXml(t.subtitle)}</text>`,
		);
	}
	return parts.join("");
}

function renderSlotCaption(
	slot: SceneSlot,
	rect: SlotRect,
	theme: ShotSpec["theme"],
): string {
	if (!slot.caption) return "";
	const fill = theme === "dark" ? "#cbd5e1" : "#475569";
	const cx = rect.x + Math.round(rect.width / 2);
	const cy = rect.y + rect.height + 22;
	return `<text x="${cx}" y="${cy}" fill="${fill}" font-family="Inter, sans-serif" font-size="14" font-weight="500" text-anchor="middle">${escapeXml(slot.caption)}</text>`;
}

function renderFastShadowRects(
	shadow: ShotSpec["shadow"],
	x: number,
	y: number,
	width: number,
	height: number,
	cornerRadius: number,
): string {
	if (shadow.preset === "none" || shadow.intensity <= 0) return "";
	const baseAlpha =
		shadow.preset === "soft" ? 0.14 : shadow.preset === "dramatic" ? 0.28 : 0.2;
	const scale = Math.min(1.8, Math.max(0, shadow.intensity));
	const layers = [
		{ spread: 16, dy: 18, alpha: baseAlpha * 0.35 * scale },
		{ spread: 8, dy: 10, alpha: baseAlpha * 0.55 * scale },
		{ spread: 2, dy: 4, alpha: baseAlpha * 0.75 * scale },
	];
	return layers
		.map(
			(l) =>
				`<rect x="${x - l.spread}" y="${y - l.spread + l.dy}" width="${width + l.spread * 2}" height="${height + l.spread * 2}" rx="${cornerRadius + l.spread}" fill="#000000" fill-opacity="${Math.min(0.65, l.alpha).toFixed(3)}"/>`,
		)
		.join("");
}

function getFrameChromeOverhead(style: ShotSpec["frame"]["style"]): {
	chromeW: number;
	chromeH: number;
} {
	switch (style) {
		case "none":
			return { chromeW: 0, chromeH: 0 };
		case "glass":
			return { chromeW: 24, chromeH: 24 };
		case "browser-arc":
		case "browser-chrome":
			return { chromeW: 0, chromeH: 44 };
		case "phone-pro":
		case "android-pixel":
			return { chromeW: 28, chromeH: 28 };
		case "tablet":
			return { chromeW: 36, chromeH: 36 };
		default:
			return { chromeW: 0, chromeH: 38 };
	}
}

function getBezelOuterRadius(
	style: ShotSpec["frame"]["style"],
	cornerRadius: number,
): number {
	if (style === "phone-pro") return 38;
	if (style === "android-pixel") return 30;
	if (style === "tablet") return 26;
	if (style === "terminal-ghostty" || style === "terminal-macos") {
		return Math.max(0, Math.min(cornerRadius, 24));
	}
	return cornerRadius;
}

function fitSlotRectToImage(
	rect: SlotRect,
	slotWidth: number,
	slotHeight: number,
	chromeW: number,
	chromeH: number,
): SlotRect {
	const availW = Math.max(20, rect.width - chromeW);
	const availH = Math.max(20, rect.height - chromeH);
	const scale = Math.min(availW / slotWidth, availH / slotHeight);
	const fittedContentW = Math.max(20, Math.round(slotWidth * scale));
	const fittedContentH = Math.max(20, Math.round(slotHeight * scale));
	const fittedW = Math.min(rect.width, fittedContentW + chromeW);
	const fittedH = Math.min(rect.height, fittedContentH + chromeH);
	return {
		x: rect.x + Math.round((rect.width - fittedW) / 2),
		y: rect.y + Math.round((rect.height - fittedH) / 2),
		width: fittedW,
		height: fittedH,
	};
}

export function buildSceneSvgWithMeta(
	sceneInput: ResolvedSceneInput,
	options: SceneRenderMetaOptions = {},
): SceneSvgMetaResult {
	const { spec, width, height, paletteStops, slots } = sceneInput;
	assertValidCanvasDimensions(width, height);
	validateDataImageUri(sceneInput.iconDataUri);

	const layerMode = options.layerMode ?? "full";
	const defs: string[] = [];
	const layers: string[] = [];
	const slotBoxes: SlotBoxMeta[] = [];
	let hasFrontOverlay = false;

	if (layerMode !== "overlay") {
		const bg = buildBackgroundSvg(
			spec.background,
			spec.theme,
			width,
			height,
			paletteStops,
		);
		if (bg.defs) defs.push(bg.defs);
		if (bg.body) layers.push(bg.body);

		const grain = buildGrainSvg(spec.grain, width, height);
		if (grain.defs) defs.push(grain.defs);
		if (grain.body) layers.push(grain.body);
	}

	const shadow =
		options.fastRasterShadow || layerMode === "overlay"
			? { defs: "", filterAttr: "" }
			: buildShadowDef(spec.shadow, "scene-shadow");
	if (shadow.defs) defs.push(shadow.defs);

	const hasTypo = hasTypographyContent(spec, sceneInput.iconDataUri);
	const contentArea = computeContentArea(
		spec,
		width,
		height,
		slots.length,
		hasTypo,
	);
	const rects = computeSlotRects(spec, contentArea, slots);

	for (let i = 0; i < rects.length; i++) {
		const slot = slots[i];
		const rect = rects[i];
		if (!slot || !rect) continue;

		const captionReserve = slot.caption ? 28 : 0;
		const slotHeight = Math.max(60, rect.height - captionReserve);
		const isAnsiOnlySlot =
			slot.ansiText !== undefined && slot.imageDataUri === undefined;
		const effectiveStyle: ShotSpec["frame"]["style"] =
			isAnsiOnlySlot &&
			spec.frame.style !== "terminal-ghostty" &&
			spec.frame.style !== "terminal-macos"
				? "terminal-ghostty"
				: spec.frame.style;
		const { chromeW, chromeH } = getFrameChromeOverhead(effectiveStyle);
		const fittedRect =
			slot.imageDataUri !== undefined &&
			slot.width !== undefined &&
			slot.height !== undefined &&
			slot.width > 0 &&
			slot.height > 0
				? fitSlotRectToImage(
						{ ...rect, height: slotHeight },
						slot.width,
						slot.height,
						chromeW,
						chromeH,
					)
				: { ...rect, height: slotHeight };
		const outerRadius = getBezelOuterRadius(
			effectiveStyle,
			spec.frame.cornerRadius,
		);

		if (options.fastRasterShadow && layerMode !== "overlay") {
			layers.push(
				renderFastShadowRects(
					spec.shadow,
					fittedRect.x,
					fittedRect.y,
					fittedRect.width,
					fittedRect.height,
					outerRadius,
				),
			);
		}

		const bezel = renderBezel({
			id: sanitizeSvgId(slot.id),
			frame: { ...spec.frame, style: effectiveStyle },
			theme: spec.theme,
			x: fittedRect.x,
			y: fittedRect.y,
			width: fittedRect.width,
			height: fittedRect.height,
			contentDataUri: layerMode === "full" ? slot.imageDataUri : undefined,
			ansiText: slot.ansiText,
			shadowFilterAttr: shadow.filterAttr,
		});
		slotBoxes.push({ slotIndex: i, contentBox: bezel.contentBox });
		if (bezel.frontBody.length > 0) {
			hasFrontOverlay = true;
		}

		if (layerMode === "underlay") {
			if (bezel.defs) defs.push(bezel.defs);
			if (bezel.backBody) layers.push(bezel.backBody);
			if (slot.caption) {
				layers.push(renderSlotCaption(slot, fittedRect, spec.theme));
			}
		} else if (layerMode === "overlay") {
			if (bezel.frontBody) {
				layers.push(bezel.frontBody);
			}
		} else {
			if (bezel.defs) defs.push(bezel.defs);
			layers.push(bezel.body);
			if (slot.caption) {
				layers.push(renderSlotCaption(slot, fittedRect, spec.theme));
			}
		}
	}

	if (layerMode !== "overlay") {
		if (sceneInput.typographySvg) {
			const { inner, viewBoxAttr } = validateAndExtractOverlayInner(
				sceneInput.typographySvg,
			);
			const box = computeTypographyBox(spec, width, height, slots.length);
			const vb = viewBoxAttr || ` viewBox="0 0 ${box.width} ${box.height}"`;
			layers.push(
				`<svg x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"${vb}>${inner}</svg>`,
			);
		} else if (spec.layout.kind === "hero-banner" && slots.length === 0) {
			const box = computeTypographyBox(spec, width, height, 0);
			layers.push(renderFallbackHeroTypography(spec, box));
		}
	}

	const defsBlock = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
	const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defsBlock}${layers.join("")}</svg>`;
	return { svgString, slotBoxes, hasFrontOverlay };
}

export function buildSceneSvg(sceneInput: ResolvedSceneInput): string {
	return buildSceneSvgWithMeta(sceneInput).svgString;
}
