import { ShotgraftError } from "../contracts/envelopes.js";
import {
	assertNoExternalResources,
	escapeXml,
} from "../security/input-guard.js";
import type { BezelRenderInput, BezelRenderOutput } from "./types.js";

export type DesktopFrameStyle =
	| "none"
	| "macos-dark"
	| "macos-light"
	| "glass"
	| "browser-arc"
	| "browser-chrome"
	| "vscode"
	| "split-diff";

export function validateDataImageUri(
	uri: string | undefined,
): string | undefined {
	if (uri === undefined) return undefined;
	assertNoExternalResources(uri);
	if (!/^data:image\/(?:png|jpeg|webp|svg\+xml);base64,/i.test(uri)) {
		throw new ShotgraftError(
			"EXTERNAL_RESOURCE_BLOCKED",
			"Embedded image URI must be a local base64 data:image/ URI",
		);
	}
	return uri;
}

export function sanitizeSvgId(raw: string): string {
	const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "-");
	return cleaned.length > 0 ? cleaned : "slot";
}

function renderContentImage(
	dataUri: string | undefined,
	clipId: string,
	bx: number,
	by: number,
	bw: number,
	bh: number,
	theme: "dark" | "light",
): string {
	const fallbackFill = theme === "dark" ? "#0b1120" : "#f8fafc";
	const bgRect = `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${fallbackFill}" clip-path="url(#${clipId})"/>`;
	if (!dataUri) return bgRect;
	return `${bgRect}<image href="${escapeXml(dataUri)}" x="${bx}" y="${by}" width="${bw}" height="${bh}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})"/>`;
}

export function renderDesktopBezel(
	input: BezelRenderInput & {
		frame: BezelRenderInput["frame"] & { style: DesktopFrameStyle };
	},
): BezelRenderOutput {
	const { id, frame, theme, x, y, width, height } = input;
	const safeUri = validateDataImageUri(input.contentDataUri);
	const clipId = `clip-${sanitizeSvgId(id)}`;
	const r = Math.max(
		0,
		Math.min(frame.cornerRadius, Math.floor(Math.min(width, height) / 4)),
	);
	const shadowAttr = input.shadowFilterAttr ?? "";
	const style = frame.style;

	if (style === "none") {
		const defs = `<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}"/></clipPath>`;
		const content = renderContentImage(
			safeUri,
			clipId,
			x,
			y,
			width,
			height,
			theme,
		);
		const ring = frame.borderRing
			? `<rect x="${x + 0.5}" y="${y + 0.5}" width="${Math.max(1, width - 1)}" height="${Math.max(1, height - 1)}" rx="${r}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>`
			: "";
		return {
			defs,
			body: `<g${shadowAttr}>${content}${ring}</g>`,
			backBody: "",
			frontBody: ring,
			contentBox: {
				x,
				y,
				width,
				height,
				cornerRadius: r,
				topCornerRadius: r,
				bottomCornerRadius: r,
			},
		};
	}

	const isLight =
		style === "macos-light" ||
		(style !== "macos-dark" && style !== "vscode" && theme === "light");
	const chromeBg =
		style === "glass"
			? isLight
				? "rgba(255,255,255,0.42)"
				: "rgba(15,23,42,0.52)"
			: style === "vscode"
				? "#1e1e2e"
				: isLight
					? "#f1f5f9"
					: "#18181b";
	const borderStroke =
		style === "glass"
			? "rgba(255,255,255,0.34)"
			: isLight
				? "rgba(15,23,42,0.12)"
				: "rgba(255,255,255,0.12)";
	const titleColor = isLight ? "#334155" : "#cbd5e1";

	if (style === "glass") {
		const pad = 12;
		const cx = x + pad;
		const cy = y + pad;
		const cw = Math.max(20, width - pad * 2);
		const ch = Math.max(20, height - pad * 2);
		const cr = Math.max(0, r - 4);
		const defs = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${cr}"/></clipPath>`;
		const outer = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${chromeBg}" stroke="${borderStroke}" stroke-width="1.5"/>`;
		const content = renderContentImage(safeUri, clipId, cx, cy, cw, ch, theme);
		return {
			defs,
			body: `<g${shadowAttr}>${outer}${content}</g>`,
			backBody: outer,
			frontBody: "",
			contentBox: {
				x: cx,
				y: cy,
				width: cw,
				height: ch,
				cornerRadius: cr,
				topCornerRadius: cr,
				bottomCornerRadius: cr,
			},
		};
	}

	const headerH =
		style === "browser-arc" || style === "browser-chrome" ? 44 : 38;
	const cx = x;
	const cy = y + headerH;
	const cw = Math.max(1, width);
	const ch = Math.max(1, height - headerH);

	const defs = `<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}"/></clipPath>`;
	const outerBg = `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${chromeBg}"/>`;
	const headerDivider = `<line x1="${x}" y1="${cy}" x2="${x + width}" y2="${cy}" stroke="${borderStroke}" stroke-width="1"/>`;
	const trafficLights =
		`<circle cx="${x + 20}" cy="${y + headerH / 2}" r="5.5" fill="#ff5f57"/>` +
		`<circle cx="${x + 38}" cy="${y + headerH / 2}" r="5.5" fill="#febc2e"/>` +
		`<circle cx="${x + 56}" cy="${y + headerH / 2}" r="5.5" fill="#28c840"/>`;

	let headerDetail = "";
	if (style === "browser-arc" || style === "browser-chrome") {
		const maxPillW = Math.max(40, width - 148);
		const pillW = Math.min(
			maxPillW,
			Math.min(420, Math.max(140, Math.round(width * 0.44))),
		);
		const pillX = width < 240 ? x + 76 : x + Math.round((width - pillW) / 2);
		const pillY = y + 9;
		const pillFill = isLight ? "rgba(15,23,42,0.06)" : "rgba(255,255,255,0.08)";
		const urlText = escapeXml(frame.url ?? frame.title ?? "");
		headerDetail = `<rect x="${pillX}" y="${pillY}" width="${pillW}" height="26" rx="8" fill="${pillFill}"/>`;
		if (urlText) {
			headerDetail += `<text x="${pillX + pillW / 2}" y="${y + 26}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" fill="${titleColor}">${urlText}</text>`;
		}
	} else if (style === "split-diff") {
		const leftLabel = escapeXml(frame.splitLabels?.left ?? "Before");
		const rightLabel = escapeXml(frame.splitLabels?.right ?? "After");
		headerDetail =
			`<text x="${x + width * 0.25}" y="${y + 24}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${titleColor}">${leftLabel}</text>` +
			`<text x="${x + width * 0.75}" y="${y + 24}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${titleColor}">${rightLabel}</text>`;
	} else if (style === "vscode") {
		const title = escapeXml(frame.title ?? "shotgraft.ts");
		headerDetail =
			`<rect x="${x + 76}" y="${y + 6}" width="160" height="32" rx="6" fill="#181825"/>` +
			`<text x="${x + 156}" y="${y + 24}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" fill="#e2e8f0">${title}</text>`;
	} else if (frame.title) {
		headerDetail = `<text x="${x + width / 2}" y="${y + 23}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${titleColor}">${escapeXml(frame.title)}</text>`;
	}

	const content = renderContentImage(safeUri, clipId, cx, cy, cw, ch, theme);
	const splitLine =
		style === "split-diff"
			? `<line x1="${x + width / 2}" y1="${cy}" x2="${x + width / 2}" y2="${y + height}" stroke="rgba(15,23,42,0.55)" stroke-width="3"/><line x1="${x + width / 2}" y1="${cy}" x2="${x + width / 2}" y2="${y + height}" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>`
			: "";
	const ring = frame.borderRing
		? `<rect x="${x + 0.5}" y="${y + 0.5}" width="${Math.max(1, width - 1)}" height="${Math.max(1, height - 1)}" rx="${r}" fill="none" stroke="${borderStroke}" stroke-width="1"/>`
		: "";

	return {
		defs,
		body: `<g${shadowAttr}>${outerBg}${content}${headerDivider}${trafficLights}${headerDetail}${splitLine}${ring}</g>`,
		backBody: `${outerBg}${trafficLights}${headerDetail}`,
		frontBody: `${headerDivider}${splitLine}${ring}`,
		contentBox: {
			x: cx,
			y: cy,
			width: cw,
			height: ch,
			cornerRadius: 0,
			topCornerRadius: 0,
			bottomCornerRadius: r,
		},
	};
}
