import { Resvg } from "@resvg/resvg-js";
import { ShotgraftError } from "../contracts/envelopes.js";
import { MAX_OUTPUT_DIMENSION } from "../contracts/shot-spec.js";
import { getBundledFonts } from "../templates/fonts.js";

export interface RasterizeOptions {
	width: number;
	height: number;
	fitToWidth?: number;
}

export interface RasterizeRgbaResult {
	pixels: Buffer;
	width: number;
	height: number;
}

function assertRasterDimensions(width: number, height: number): void {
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
			"Rasterizer width and height must be positive integers",
			{ width, height },
		);
	}

	if (width > MAX_OUTPUT_DIMENSION || height > MAX_OUTPUT_DIMENSION) {
		throw new ShotgraftError(
			"PIXEL_LIMIT_EXCEEDED",
			`Rasterizer dimensions ${width}x${height} exceed ${MAX_OUTPUT_DIMENSION}px maximum`,
			{ width, height, maxDimension: MAX_OUTPUT_DIMENSION },
		);
	}
}

function renderWithResvg(svgString: string, options: RasterizeOptions) {
	assertRasterDimensions(options.width, options.height);
	if (options.fitToWidth !== undefined) {
		assertRasterDimensions(options.fitToWidth, options.height);
	}

	const fonts = getBundledFonts();

	try {
		const resvg = new Resvg(svgString, {
			font: {
				loadSystemFonts: false,
				fontFiles: [...fonts.fontFiles],
				defaultFontFamily: "Inter",
				sansSerifFamily: "Inter",
				monospaceFamily: "Source Code Pro",
			},
			fitTo:
				options.fitToWidth !== undefined
					? { mode: "width", value: options.fitToWidth }
					: { mode: "original" },
			logLevel: "error",
		});
		return resvg.render();
	} catch (err) {
		throw new ShotgraftError(
			"RENDER_ERROR",
			`Failed to rasterize SVG: ${err instanceof Error ? err.message : String(err)}`,
		);
	}
}

export function rasterizeSvgToPng(
	svgString: string,
	options: RasterizeOptions,
): Buffer {
	const rendered = renderWithResvg(svgString, options);
	return rendered.asPng();
}

export function rasterizeSvgToRgba(
	svgString: string,
	options: RasterizeOptions,
): RasterizeRgbaResult {
	const rendered = renderWithResvg(svgString, options);
	return {
		pixels: rendered.pixels,
		width: rendered.width,
		height: rendered.height,
	};
}
