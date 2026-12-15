import type { ShotSpec } from "../contracts/shot-spec.js";
import { escapeXml } from "../security/input-guard.js";
import { sanitizeSvgId } from "./bezels-desktop.js";
import type { BackgroundRenderOutput, ShadowRenderOutput } from "./types.js";

export function clampGrainOctaves(numOctaves: number): number {
	if (!Number.isFinite(numOctaves)) return 3;
	return Math.min(9, Math.max(1, Math.trunc(numOctaves)));
}

function clampFinite(
	value: number,
	min: number,
	max: number,
	fallback: number,
): number {
	if (!Number.isFinite(value)) return fallback;
	return Math.max(min, Math.min(max, value));
}

function normalizeStops(
	paletteStops: readonly string[],
	theme: ShotSpec["theme"],
): [string, string, string] {
	const fallback: [string, string, string] =
		theme === "light"
			? ["#e2e8f0", "#cbd5e1", "#93c5fd"]
			: ["#0f172a", "#1e1b4b", "#4f46e5"];
	const s0 = paletteStops[0] ?? fallback[0];
	const s1 = paletteStops[1] ?? fallback[1];
	const s2 = paletteStops[2] ?? fallback[2];
	return [s0, s1, s2];
}

export function buildBackgroundSvg(
	bg: ShotSpec["background"],
	theme: ShotSpec["theme"],
	width: number,
	height: number,
	paletteStops: readonly string[],
): BackgroundRenderOutput {
	const preset = bg.preset;
	if (preset === "transparent") {
		return { defs: "", body: "" };
	}

	const [c0, c1, c2] = normalizeStops(bg.paletteStops ?? paletteStops, theme);
	const angle = clampFinite(bg.angleDeg, 0, 360, 135);
	const patternOpacity = clampFinite(bg.patternOpacity, 0, 1, 0.14);

	if (preset === "obsidian-matte") {
		const fill = theme === "light" ? "#f1f5f9" : "#09090b";
		const glow = theme === "light" ? "#cbd5e1" : "#1e293b";
		const defs = `<radialGradient id="bg-obs" cx="50%" cy="20%" r="80%"><stop offset="0%" stop-color="${escapeXml(glow)}"/><stop offset="100%" stop-color="${escapeXml(fill)}"/></radialGradient>`;
		return {
			defs,
			body: `<rect width="${width}" height="${height}" fill="url(#bg-obs)"/>`,
		};
	}

	if (preset === "archival-paper") {
		const base = theme === "light" ? "#f6f3eb" : "#1c1917";
		const edge = theme === "light" ? "#e7e0d2" : "#0c0a09";
		const defs = `<linearGradient id="bg-paper" gradientTransform="rotate(${angle} 0.5 0.5)"><stop offset="0%" stop-color="${escapeXml(base)}"/><stop offset="100%" stop-color="${escapeXml(edge)}"/></linearGradient>`;
		return {
			defs,
			body: `<rect width="${width}" height="${height}" fill="url(#bg-paper)"/>`,
		};
	}

	if (preset === "dot-grid") {
		const base = theme === "light" ? "#f8fafc" : "#090d16";
		const dotColor = theme === "light" ? "#64748b" : "#94a3b8";
		const defs =
			`<pattern id="bg-dots" width="24" height="24" patternUnits="userSpaceOnUse">` +
			`<circle cx="12" cy="12" r="1.35" fill="${dotColor}" fill-opacity="${patternOpacity.toFixed(2)}"/>` +
			`</pattern>`;
		return {
			defs,
			body:
				`<rect width="${width}" height="${height}" fill="${base}"/>` +
				`<rect width="${width}" height="${height}" fill="url(#bg-dots)"/>`,
		};
	}

	if (preset === "cosmic-aurora") {
		const base = theme === "light" ? "#eef2ff" : "#050816";
		const defs =
			`<radialGradient id="bg-aur-1" cx="18%" cy="18%" r="65%"><stop offset="0%" stop-color="#6366f1" stop-opacity="0.55"/><stop offset="100%" stop-color="#6366f1" stop-opacity="0"/></radialGradient>` +
			`<radialGradient id="bg-aur-2" cx="84%" cy="82%" r="60%"><stop offset="0%" stop-color="#ec4899" stop-opacity="0.45"/><stop offset="100%" stop-color="#ec4899" stop-opacity="0"/></radialGradient>` +
			`<radialGradient id="bg-aur-3" cx="55%" cy="30%" r="55%"><stop offset="0%" stop-color="#06b6d4" stop-opacity="0.35"/><stop offset="100%" stop-color="#06b6d4" stop-opacity="0"/></radialGradient>`;
		return {
			defs,
			body:
				`<rect width="${width}" height="${height}" fill="${base}"/>` +
				`<rect width="${width}" height="${height}" fill="url(#bg-aur-1)"/>` +
				`<rect width="${width}" height="${height}" fill="url(#bg-aur-2)"/>` +
				`<rect width="${width}" height="${height}" fill="url(#bg-aur-3)"/>`,
		};
	}

	if (preset === "custom-gradient") {
		const defs =
			`<linearGradient id="bg-custom" gradientTransform="rotate(${angle} 0.5 0.5)">` +
			`<stop offset="0%" stop-color="${escapeXml(c0)}"/>` +
			`<stop offset="50%" stop-color="${escapeXml(c1)}"/>` +
			`<stop offset="100%" stop-color="${escapeXml(c2)}"/>` +
			`</linearGradient>`;
		return {
			defs,
			body: `<rect width="${width}" height="${height}" fill="url(#bg-custom)"/>`,
		};
	}

	// auto-mesh: multi-stop linear base + dual radial mesh blobs derived from OKLCH stops
	const defs =
		`<linearGradient id="bg-mesh-base" gradientTransform="rotate(${angle} 0.5 0.5)">` +
		`<stop offset="0%" stop-color="${escapeXml(c0)}"/>` +
		`<stop offset="100%" stop-color="${escapeXml(c1)}"/>` +
		`</linearGradient>` +
		`<radialGradient id="bg-mesh-glow-a" cx="22%" cy="22%" r="68%">` +
		`<stop offset="0%" stop-color="${escapeXml(c2)}" stop-opacity="0.62"/>` +
		`<stop offset="100%" stop-color="${escapeXml(c2)}" stop-opacity="0"/>` +
		`</radialGradient>` +
		`<radialGradient id="bg-mesh-glow-b" cx="82%" cy="78%" r="64%">` +
		`<stop offset="0%" stop-color="${escapeXml(c1)}" stop-opacity="0.52"/>` +
		`<stop offset="100%" stop-color="${escapeXml(c1)}" stop-opacity="0"/>` +
		`</radialGradient>`;

	return {
		defs,
		body:
			`<rect width="${width}" height="${height}" fill="url(#bg-mesh-base)"/>` +
			`<rect width="${width}" height="${height}" fill="url(#bg-mesh-glow-a)"/>` +
			`<rect width="${width}" height="${height}" fill="url(#bg-mesh-glow-b)"/>`,
	};
}

export function buildGrainSvg(
	grain: ShotSpec["grain"],
	width: number,
	height: number,
): BackgroundRenderOutput {
	if (!grain.enabled || grain.opacity <= 0) {
		return { defs: "", body: "" };
	}

	const octaves = clampGrainOctaves(grain.numOctaves);
	const freq = clampFinite(grain.baseFrequency, 0.1, 2.5, 0.75);
	const opacity = clampFinite(grain.opacity, 0, 0.5, 0.06);
	const seed = Math.trunc(clampFinite(grain.seed, 0, 9999, 42));

	const defs =
		`<filter id="grain-turb">` +
		`<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch"/>` +
		`</filter>` +
		`<pattern id="grain-pattern" width="128" height="128" patternUnits="userSpaceOnUse">` +
		`<rect width="128" height="128" filter="url(#grain-turb)"/>` +
		`</pattern>`;

	const body = `<rect width="${width}" height="${height}" fill="url(#grain-pattern)" opacity="${opacity}"/>`;
	return { defs, body };
}

export function buildShadowDef(
	shadow: ShotSpec["shadow"],
	filterId: string,
): ShadowRenderOutput {
	if (shadow.preset === "none" || shadow.intensity <= 0) {
		return { defs: "", filterAttr: "" };
	}

	const safeId = sanitizeSvgId(filterId);
	const scale = clampFinite(shadow.intensity, 0, 2, 1);

	const params =
		shadow.preset === "soft"
			? { dy: 12, stdDeviation: 18, opacity: 0.28 }
			: shadow.preset === "dramatic"
				? { dy: 30, stdDeviation: 36, opacity: 0.58 }
				: { dy: 20, stdDeviation: 26, opacity: 0.42 };

	const finalOpacity = Math.min(0.85, params.opacity * scale).toFixed(2);
	const defs =
		`<filter id="${safeId}" x="-20%" y="-20%" width="140%" height="150%">` +
		`<feDropShadow dx="0" dy="${params.dy}" stdDeviation="${params.stdDeviation}" flood-color="#000000" flood-opacity="${finalOpacity}"/>` +
		`</filter>`;

	return {
		defs,
		filterAttr: ` filter="url(#${safeId})"`,
	};
}
