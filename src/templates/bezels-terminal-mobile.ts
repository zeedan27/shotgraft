import { parseAnsiToLines } from "../engine/ansi-parser.js";
import { escapeXml } from "../security/input-guard.js";
import { sanitizeSvgId, validateDataImageUri } from "./bezels-desktop.js";
import type { BezelRenderInput, BezelRenderOutput } from "./types.js";

export type TerminalMobileFrameStyle =
	| "terminal-ghostty"
	| "terminal-macos"
	| "phone-pro"
	| "android-pixel"
	| "tablet";

function renderAnsiTerminalBody(
	ansiText: string,
	clipId: string,
	cx: number,
	cy: number,
	cw: number,
	ch: number,
): string {
	const lines = parseAnsiToLines(ansiText);
	const fontSize = Math.max(11, Math.min(15, Math.round(cw / 56)));
	const lineHeight = Math.round(fontSize * 1.5);
	const padX = 20;
	const padY = 24;
	const maxLines = Math.max(1, Math.floor((ch - padY) / lineHeight));
	const visibleLines = lines.slice(0, maxLines);

	const textNodes = visibleLines
		.map((spans, rowIdx) => {
			const baselineY = cy + padY + rowIdx * lineHeight;
			if (spans.length === 0) {
				return "";
			}
			const tspanNodes = spans
				.map((span) => {
					const fill = escapeXml(span.color ?? "#e2e8f0");
					const weightAttr = span.bold ? ' font-weight="700"' : "";
					const styleAttr = span.italic ? ' font-style="italic"' : "";
					const opacityAttr = span.dim ? ' opacity="0.65"' : "";
					return `<tspan fill="${fill}"${weightAttr}${styleAttr}${opacityAttr}>${escapeXml(span.text)}</tspan>`;
				})
				.join("");
			return `<text x="${cx + padX}" y="${baselineY}" font-family="Source Code Pro, monospace" font-size="${fontSize}" xml:space="preserve">${tspanNodes}</text>`;
		})
		.join("");

	return `<g clip-path="url(#${clipId})">${textNodes}</g>`;
}

export function renderTerminalMobileBezel(
	input: BezelRenderInput & {
		frame: BezelRenderInput["frame"] & { style: TerminalMobileFrameStyle };
	},
): BezelRenderOutput {
	const { id, frame, theme, x, y, width, height } = input;
	const safeUri = validateDataImageUri(input.contentDataUri);
	const clipId = `clip-${sanitizeSvgId(id)}`;
	const shadowAttr = input.shadowFilterAttr ?? "";
	const style = frame.style;

	if (style === "terminal-ghostty" || style === "terminal-macos") {
		const r = Math.max(0, Math.min(frame.cornerRadius, 24));
		const headerH = 38;
		const bg = style === "terminal-ghostty" ? "#0d1117" : "#14161a";
		const headerBg = style === "terminal-ghostty" ? "#161b22" : "#1e2026";
		const border = "rgba(255,255,255,0.12)";
		const cx = x;
		const cy = y + headerH;
		const cw = Math.max(1, width);
		const ch = Math.max(1, height - headerH);

		const defs = `<clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}"/></clipPath>`;
		const shell =
			`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" fill="${bg}"/>` +
			`<rect x="${x}" y="${y}" width="${width}" height="${headerH}" rx="${r}" fill="${headerBg}"/>` +
			`<rect x="${x}" y="${y + headerH - r}" width="${width}" height="${r}" fill="${headerBg}"/>` +
			`<line x1="${x}" y1="${cy}" x2="${x + width}" y2="${cy}" stroke="${border}" stroke-width="1"/>` +
			`<circle cx="${x + 20}" cy="${y + 19}" r="5.5" fill="#ff5f57"/>` +
			`<circle cx="${x + 38}" cy="${y + 19}" r="5.5" fill="#febc2e"/>` +
			`<circle cx="${x + 56}" cy="${y + 19}" r="5.5" fill="#28c840"/>` +
			`<text x="${x + width / 2}" y="${y + 23}" text-anchor="middle" font-family="Source Code Pro, monospace" font-size="12" fill="#94a3b8">${escapeXml(frame.title ?? "shotgraft")}</text>`;

		const inner =
			input.ansiText !== undefined
				? renderAnsiTerminalBody(input.ansiText, clipId, cx, cy, cw, ch)
				: safeUri
					? `<image href="${escapeXml(safeUri)}" x="${cx}" y="${cy}" width="${cw}" height="${ch}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
					: "";

		const ring = frame.borderRing
			? `<rect x="${x + 0.5}" y="${y + 0.5}" width="${Math.max(1, width - 1)}" height="${Math.max(1, height - 1)}" rx="${r}" fill="none" stroke="${border}" stroke-width="1"/>`
			: "";

		return {
			defs,
			body: `<g${shadowAttr}>${shell}${inner}${ring}</g>`,
			backBody: input.ansiText !== undefined ? `${shell}${inner}` : shell,
			frontBody: ring,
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

	// Clean-room mobile / tablet bezels (phone-pro, android-pixel, tablet)
	const bezelPad = style === "tablet" ? 18 : 14;
	const outerR =
		style === "phone-pro" ? 38 : style === "android-pixel" ? 30 : 26;
	const innerR = Math.max(8, outerR - bezelPad + 4);
	const cx = x + bezelPad;
	const cy = y + bezelPad;
	const cw = Math.max(20, width - bezelPad * 2);
	const ch = Math.max(20, height - bezelPad * 2);

	const bodyFill = theme === "light" ? "#e2e8f0" : "#18181b";
	const screenFill = theme === "light" ? "#ffffff" : "#09090b";
	const rimStroke =
		theme === "light" ? "rgba(15,23,42,0.18)" : "rgba(255,255,255,0.20)";

	const defs = `<clipPath id="${clipId}"><rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${innerR}"/></clipPath>`;
	const chassis =
		`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${outerR}" fill="${bodyFill}" stroke="${rimStroke}" stroke-width="2"/>` +
		`<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" rx="${innerR}" fill="${screenFill}"/>`;

	const screenImg = safeUri
		? `<image href="${escapeXml(safeUri)}" x="${cx}" y="${cy}" width="${cw}" height="${ch}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>`
		: "";

	let sensorCutout = "";
	if (style === "phone-pro") {
		const pillW = Math.min(84, Math.round(cw * 0.28));
		sensorCutout = `<rect x="${x + width / 2 - pillW / 2}" y="${cy + 8}" width="${pillW}" height="16" rx="8" fill="#09090b"/>`;
	} else if (style === "android-pixel") {
		sensorCutout = `<circle cx="${x + width / 2}" cy="${cy + 14}" r="5" fill="#09090b"/>`;
	} else {
		sensorCutout = `<circle cx="${x + width / 2}" cy="${y + bezelPad / 2}" r="3" fill="#334155"/>`;
	}

	return {
		defs,
		body: `<g${shadowAttr}>${chassis}${screenImg}${sensorCutout}</g>`,
		backBody: chassis,
		frontBody: sensorCutout,
		contentBox: {
			x: cx,
			y: cy,
			width: cw,
			height: ch,
			cornerRadius: innerR,
			topCornerRadius: innerR,
			bottomCornerRadius: innerR,
		},
	};
}
