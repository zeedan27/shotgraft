import { ShotgraftError } from "../contracts/envelopes.js";

export const MAX_INPUT_FILE_BYTES = 25 * 1024 * 1024;

const EXTERNAL_SCHEME_PATTERN = /^\s*(https?|ftp|file):\/\//i;
const INLINE_EXTERNAL_URL_PATTERN = /(https?|ftp|file):\/\//i;

const DANGEROUS_SVG_PATTERNS: readonly { pattern: RegExp; reason: string }[] = [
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
		pattern: /\b(?:xlink:)?href\s*=\s*(?!["']?#)/i,
		reason: "external or non-fragment href references are blocked",
	},
	{
		pattern: /\burl\(\s*(?!["']?#)/i,
		reason: "external or non-fragment url() references are blocked",
	},
	{
		pattern: /\battributeName\s*=\s*["']?\s*(?:xlink:)?href\b/i,
		reason: "SMIL href animation is blocked",
	},
];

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
		})
		.replace(/\\([^\r\n\f0-9a-fA-F])/g, "$1");
}

function hasSvgRootElement(svgText: string): boolean {
	const stripped = svgText
		.replace(/^\uFEFF/, "")
		.replace(/^(?:\s|<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->)*/i, "");
	return /^<svg\b/i.test(stripped);
}

export function assertFileSizeWithinLimit(
	byteLength: number,
	maxBytes: number = MAX_INPUT_FILE_BYTES,
): void {
	if (!Number.isFinite(byteLength) || byteLength < 0) {
		throw new ShotgraftError("VALIDATION_ERROR", "Invalid file byte length", {
			byteLength,
		});
	}
	if (byteLength > maxBytes) {
		throw new ShotgraftError(
			"PIXEL_LIMIT_EXCEEDED",
			`Input file size (${byteLength} bytes) exceeds ${maxBytes} byte limit`,
			{ byteLength, maxBytes },
		);
	}
}

export function assertNoExternalResources(value: string): void {
	if (
		EXTERNAL_SCHEME_PATTERN.test(value) ||
		INLINE_EXTERNAL_URL_PATTERN.test(value)
	) {
		throw new ShotgraftError(
			"EXTERNAL_RESOURCE_BLOCKED",
			"External network or file URI references are blocked",
		);
	}
}

export function sanitizeSvgContent(svgText: string): string {
	const inspected = decodeSvgForInspection(svgText);

	for (const { pattern, reason } of DANGEROUS_SVG_PATTERNS) {
		if (pattern.test(svgText) || pattern.test(inspected)) {
			throw new ShotgraftError(
				"EXTERNAL_RESOURCE_BLOCKED",
				`Unsafe SVG content rejected: ${reason}`,
			);
		}
	}

	if (!hasSvgRootElement(svgText)) {
		throw new ShotgraftError(
			"UNSUPPORTED_FORMAT",
			"SVG input must have an <svg> root element",
		);
	}

	const withoutStdXmlns = inspected.replace(
		/\bxmlns(?::[a-z0-9_-]+)?\s*=\s*["']http:\/\/www\.w3\.org\/[^"']*["']/gi,
		"",
	);
	if (INLINE_EXTERNAL_URL_PATTERN.test(withoutStdXmlns)) {
		throw new ShotgraftError(
			"EXTERNAL_RESOURCE_BLOCKED",
			"Unsafe SVG content rejected: external URI references are blocked",
		);
	}

	return svgText;
}

export function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}
