import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	extractOklchPalette,
	oklchToHex,
	PERSPECTIVE_QUADS,
	parseAnsiToLines,
	rgbToOklch,
	warpHomography,
} from "../src/index.js";

async function expectAsyncErrorCode(
	fn: () => Promise<unknown>,
	expectedCode: string,
): Promise<void> {
	let caught: unknown;
	try {
		await fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(ShotgraftError);
	expect((caught as ShotgraftError).code).toBe(expectedCode);
}

function expectSyncErrorCode(fn: () => unknown, expectedCode: string): void {
	let caught: unknown;
	try {
		fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(ShotgraftError);
	expect((caught as ShotgraftError).code).toBe(expectedCode);
}

async function makeThreeBandPng(): Promise<Buffer> {
	const width = 90;
	const height = 90;
	const raw = Buffer.alloc(width * height * 4);
	for (let y = 0; y < height; y++) {
		const band =
			y < 30
				? [30, 58, 138, 255]
				: y < 60
					? [236, 72, 153, 255]
					: [16, 185, 129, 255];
		for (let x = 0; x < width; x++) {
			const idx = (y * width + x) * 4;
			raw[idx] = band[0] ?? 0;
			raw[idx + 1] = band[1] ?? 0;
			raw[idx + 2] = band[2] ?? 0;
			raw[idx + 3] = band[3] ?? 255;
		}
	}
	return sharp(raw, { raw: { width, height, channels: 4 } })
		.png()
		.toBuffer();
}

describe("OKLCH palette extractor", () => {
	it("roundtrips sRGB <-> OKLCH <-> hex accurately", () => {
		const samples: Array<[number, number, number]> = [
			[255, 0, 0],
			[0, 255, 0],
			[0, 0, 255],
			[15, 23, 42],
			[255, 255, 255],
		];
		for (const [r, g, b] of samples) {
			const hex = oklchToHex(rgbToOklch(r, g, b));
			expect(hex).toMatch(/^#[0-9a-f]{6}$/);
			const rr = Number.parseInt(hex.slice(1, 3), 16);
			const gg = Number.parseInt(hex.slice(3, 5), 16);
			const bb = Number.parseInt(hex.slice(5, 7), 16);
			expect(Math.abs(rr - r)).toBeLessThanOrEqual(2);
			expect(Math.abs(gg - g)).toBeLessThanOrEqual(2);
			expect(Math.abs(bb - b)).toBeLessThanOrEqual(2);
		}
	});

	it("extracts deterministic 2/3/4 OKLCH palette stops from multi-band PNG", async () => {
		const png = await makeThreeBandPng();
		const stops2 = await extractOklchPalette(png, 2);
		const stops3a = await extractOklchPalette(png, 3);
		const stops3b = await extractOklchPalette(png, 3);
		const stops4 = await extractOklchPalette(png, 4);

		expect(stops2).toHaveLength(2);
		expect(stops3a).toHaveLength(3);
		expect(stops4).toHaveLength(4);
		expect(stops3a).toEqual(stops3b);
		for (const s of stops3a) {
			expect(s).toMatch(/^#[0-9a-f]{6}$/);
		}
		// Verify extracted stops actually match the 3 synthetic bands (#1e3a8a, #ec4899, #10b981)
		const hexDist = (a: string, b: string): number => {
			const ar = Number.parseInt(a.slice(1, 3), 16);
			const ag = Number.parseInt(a.slice(3, 5), 16);
			const ab = Number.parseInt(a.slice(5, 7), 16);
			const br = Number.parseInt(b.slice(1, 3), 16);
			const bg = Number.parseInt(b.slice(3, 5), 16);
			const bb = Number.parseInt(b.slice(5, 7), 16);
			return Math.max(Math.abs(ar - br), Math.abs(ag - bg), Math.abs(ab - bb));
		};
		for (const expectedHex of ["#1e3a8a", "#ec4899", "#10b981"]) {
			expect(
				stops3a.some((s) => hexDist(s, expectedHex) <= 15),
				`Expected a stop near ${expectedHex}, got ${stops3a.join(", ")}`,
			).toBe(true);
		}
	});

	it("preserves both colors on a 2-color image when stopCount is 3", async () => {
		const width = 64;
		const height = 64;
		const raw = Buffer.alloc(width * height * 4);
		for (let y = 0; y < height; y++) {
			const c = y < 32 ? [15, 23, 42, 255] : [56, 189, 248, 255];
			for (let x = 0; x < width; x++) {
				const idx = (y * width + x) * 4;
				raw[idx] = c[0] ?? 0;
				raw[idx + 1] = c[1] ?? 0;
				raw[idx + 2] = c[2] ?? 0;
				raw[idx + 3] = c[3] ?? 255;
			}
		}
		const twoColorPng = await sharp(raw, {
			raw: { width, height, channels: 4 },
		})
			.png()
			.toBuffer();
		const stops = await extractOklchPalette(twoColorPng, 3);
		expect(stops).toHaveLength(3);
		expect(stops).toContain("#0f172a");
		expect(stops).toContain("#38bdf8");
	});

	it("handles solid-color and fully transparent PNGs cleanly", async () => {
		const solid = await sharp({
			create: {
				width: 32,
				height: 32,
				channels: 4,
				background: { r: 59, g: 130, b: 246, alpha: 1 },
			},
		})
			.png()
			.toBuffer();
		const solidStops = await extractOklchPalette(solid, 3);
		expect(solidStops).toHaveLength(3);
		expect(new Set(solidStops).size).toBeGreaterThanOrEqual(2);

		const transparent = await sharp({
			create: {
				width: 32,
				height: 32,
				channels: 4,
				background: { r: 0, g: 0, b: 0, alpha: 0 },
			},
		})
			.png()
			.toBuffer();
		const emptyStops = await extractOklchPalette(transparent, 3);
		expect(emptyStops).toHaveLength(3);
	});

	it("rejects corrupt buffers and >64 MP images with exact error codes", async () => {
		await expectAsyncErrorCode(
			() => extractOklchPalette(Buffer.from("not-an-image")),
			"UNSUPPORTED_FORMAT",
		);

		const hugePng = await sharp({
			create: {
				width: 8193,
				height: 8193,
				channels: 4,
				background: { r: 10, g: 20, b: 30, alpha: 1 },
			},
		})
			.png({ compressionLevel: 1 })
			.toBuffer();

		await expectAsyncErrorCode(
			() => extractOklchPalette(hugePng, 3),
			"PIXEL_LIMIT_EXCEEDED",
		);
	});
});

describe("2x Lanczos-3 projective homography", () => {
	function makeTestRgba(width: number, height: number): Buffer {
		const buf = Buffer.alloc(width * height * 4);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const idx = (y * width + x) * 4;
				const isStripe = Math.floor(x / 8) % 2 === 0;
				buf[idx] = isStripe ? 240 : 30;
				buf[idx + 1] = Math.floor((y / height) * 200) + 20;
				buf[idx + 2] = 180;
				buf[idx + 3] = 255;
			}
		}
		return buf;
	}

	it("preserves interior pixels on identity quad", () => {
		const w = 64;
		const h = 48;
		const src = makeTestRgba(w, h);
		const out = warpHomography(src, w, h, [
			[0, 0],
			[1, 0],
			[1, 1],
			[0, 1],
		]);
		expect(out.width).toBe(w);
		expect(out.height).toBe(h);
		expect(out.data.byteLength).toBe(w * h * 4);

		// Check interior pixel (28, 24) inside a stripe (away from x=32 step boundary)
		const idx = (24 * w + 28) * 4;
		expect(
			Math.abs((out.data[idx] ?? 0) - (src[idx] ?? 0)),
		).toBeLessThanOrEqual(4);
		expect(out.data[idx + 3]).toBe(255);
	});

	it("warps all 3 perspective presets with transparent corners and opaque interior", () => {
		const w = 80;
		const h = 60;
		const src = makeTestRgba(w, h);

		for (const preset of [
			"tilt-left",
			"tilt-right",
			"isometric-float",
		] as const) {
			const out = warpHomography(src, w, h, PERSPECTIVE_QUADS[preset], {
				supersample: 2,
			});
			expect(out.width).toBe(w);
			expect(out.height).toBe(h);

			// Top-left corner (0, 0) is outside all 3 tilted quads -> transparent
			expect(out.data[3]).toBe(0);

			// Center pixel (40, 30) is inside all 3 quads -> opaque
			const centerAlpha = out.data[(30 * w + 40) * 4 + 3];
			expect(centerAlpha).toBe(255);
		}

		const ss1 = warpHomography(src, w, h, PERSPECTIVE_QUADS["tilt-left"], {
			supersample: 1,
		});
		expect(ss1.data[(30 * w + 40) * 4 + 3]).toBe(255);
	});

	it("supports lanczos2 kernel with supersample 1 preserving crisp opaque edges without dark alpha fringes", () => {
		const w = 120;
		const h = 80;
		const src = Buffer.alloc(w * h * 4);
		for (let y = 0; y < h; y++) {
			for (let x = 0; x < w; x++) {
				const idx = (y * w + x) * 4;
				const isBar = x >= 59 && x <= 60;
				src[idx] = isBar ? 0 : 255;
				src[idx + 1] = isBar ? 0 : 255;
				src[idx + 2] = isBar ? 0 : 255;
				src[idx + 3] = 255;
			}
		}

		const out = warpHomography(src, w, h, PERSPECTIVE_QUADS["tilt-left"], {
			supersample: 1,
			kernel: "lanczos2",
		});

		expect(out.width).toBe(w);
		expect(out.height).toBe(h);
		expect(out.data[3]).toBe(0);

		const midY = Math.floor(h / 2);
		let minLum = 255;
		for (let x = 40; x <= 80; x++) {
			const idx = (midY * w + x) * 4;
			expect(out.data[idx + 3]).toBe(255);
			const lum =
				((out.data[idx] ?? 255) +
					(out.data[idx + 1] ?? 255) +
					(out.data[idx + 2] ?? 255)) /
				3;
			if (lum < minLum) minLum = lum;
		}
		expect(minLum).toBeLessThanOrEqual(40);
	});

	it("rejects non-convex quads and mismatched buffer lengths", () => {
		const src = makeTestRgba(16, 16);
		expectSyncErrorCode(
			() =>
				warpHomography(src, 16, 16, [
					[0.1, 0.1],
					[0.9, 0.9],
					[0.9, 0.1],
					[0.1, 0.9],
				]),
			"VALIDATION_ERROR",
		);
		expectSyncErrorCode(
			() =>
				warpHomography(Buffer.alloc(10), 16, 16, [
					[0, 0],
					[1, 0],
					[1, 1],
					[0, 1],
				]),
			"VALIDATION_ERROR",
		);
	});
});

describe("ANSI SGR parser", () => {
	it("parses multiline SGR styles, 16/256/24-bit colors, and strips OSC/control chars", () => {
		const input =
			"\x1b]0;Ignored Title\x07" +
			"\x1b[1;31mERR\x1b[0m \x1b[38;5;196mhot\x1b[0m\r\n" +
			"\x1b[2;3;38;2;16;185;129mok\x1b[22;23;39m!\x01";

		const lines = parseAnsiToLines(input);
		expect(lines).toEqual([
			[
				{
					text: "ERR",
					color: "#ef4444",
					bold: true,
					dim: false,
					italic: false,
				},
				{ text: " ", color: undefined, bold: false, dim: false, italic: false },
				{
					text: "hot",
					color: "#ff0000",
					bold: false,
					dim: false,
					italic: false,
				},
			],
			[
				{ text: "ok", color: "#10b981", bold: false, dim: true, italic: true },
				{ text: "!", color: undefined, bold: false, dim: false, italic: false },
			],
		]);
	});

	it("rejects ANSI text exceeding 32768 chars", () => {
		expectSyncErrorCode(
			() => parseAnsiToLines("a".repeat(32_769)),
			"VALIDATION_ERROR",
		);
	});

	it("ignores 48;5/48;2 background codes without corrupting foreground and parses colon SGR", () => {
		const lines = parseAnsiToLines(
			"\x1b[48;2;1;2;31mbg\x1b[48;5;0m2\x1b[0m \x1b[38:2::255:0:0mhi\x1b[0m",
		);
		expect(lines).toEqual([
			[
				{
					text: "bg2 ",
					color: undefined,
					bold: false,
					dim: false,
					italic: false,
				},
				{
					text: "hi",
					color: "#ff0000",
					bold: false,
					dim: false,
					italic: false,
				},
			],
		]);
	});
});
