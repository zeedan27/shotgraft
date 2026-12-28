import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	canonicalizeShotSpecJson,
	composeMockup,
	FRAME_STYLES,
	generatePictureMarkdown,
	renderDarkLightPair,
	renderHeroBanner,
	renderMockup,
} from "../src/index.js";

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

async function makeSyntheticPng(
	width: number,
	height: number,
): Promise<Buffer> {
	const raw = Buffer.alloc(width * height * 4);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const idx = (y * width + x) * 4;
			raw[idx] = Math.round((x / width) * 200) + 30;
			raw[idx + 1] = Math.round((y / height) * 180) + 40;
			raw[idx + 2] = 190;
			raw[idx + 3] = 255;
		}
	}
	return sharp(raw, { raw: { width, height, channels: 4 } })
		.png()
		.toBuffer();
}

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

describe("Core Headless Rendering Pipeline", () => {
	it("renders real PNG bytes with exact dimensions at pixelRatio 1 and 2", async () => {
		const inputPng = await makeSyntheticPng(640, 360);

		const res1 = await renderMockup(inputPng, {
			canvas: { preset: "readme-preview", pixelRatio: 1 },
			frame: { style: "macos-dark", title: "App" },
		});
		expect(Array.from(res1.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);
		expect(res1.width).toBe(1600);
		expect(res1.height).toBe(900);
		const meta1 = await sharp(res1.pngBuffer).metadata();
		expect(meta1.width).toBe(1600);
		expect(meta1.height).toBe(900);

		const res2 = await renderMockup(inputPng, {
			canvas: { preset: "readme-preview", pixelRatio: 2 },
			frame: { style: "macos-dark", title: "App" },
		});
		expect(res2.width).toBe(3200);
		expect(res2.height).toBe(1800);
		const meta2 = await sharp(res2.pngBuffer).metadata();
		expect(meta2.width).toBe(3200);
		expect(meta2.height).toBe(1800);
	});

	it("extracts deterministic OKLCH paletteStops and produces byte-identical svgString and canonical JSON", async () => {
		const inputPng = await makeSyntheticPng(320, 200);
		const spec = {
			background: { preset: "auto-mesh" as const },
			frame: { style: "browser-arc" as const, url: "shotgraft.dev" },
		};

		const a = await renderMockup(inputPng, spec);
		const b = await renderMockup(inputPng, spec);

		expect(a.paletteStops).toHaveLength(3);
		for (const stop of a.paletteStops) {
			expect(stop).toMatch(/^#[0-9a-f]{6}$/i);
		}
		expect(a.paletteStops).toEqual(b.paletteStops);
		expect(a.svgString).toBe(b.svgString);
		expect(canonicalizeShotSpecJson(a.resolvedSpec)).toBe(
			canonicalizeShotSpecJson(b.resolvedSpec),
		);
	});

	it("renders all 3 perspective presets (tilt-left, tilt-right, isometric-float) with exact dimensions", async () => {
		const inputPng = await makeSyntheticPng(400, 250);
		for (const preset of [
			"tilt-left",
			"tilt-right",
			"isometric-float",
		] as const) {
			const res = await renderMockup(inputPng, {
				canvas: { preset: "og-card" },
				perspective: { preset },
			});
			expect(Array.from(res.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);
			const meta = await sharp(res.pngBuffer).metadata();
			expect(meta.width).toBe(1200);
			expect(meta.height).toBe(630);
		}
	});

	it("renders ANSI terminal text cleanly without Satori", async () => {
		const res = await renderMockup(
			{ ansiText: "\u001b[32mPASS\u001b[0m tests/renderer.test.ts" },
			{
				frame: { style: "terminal-ghostty", title: "vitest" },
			},
		);
		expect(Array.from(res.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);
		expect(res.svgString).toContain("PASS");
		expect(res.svgString).not.toContain("<path");
	});

	it("composes 2-4 inputs across side-by-side, cascade, and bento-grid and rejects invalid counts", async () => {
		const imgA = await makeSyntheticPng(320, 200);
		const imgB = await makeSyntheticPng(320, 200);
		const imgC = await makeSyntheticPng(320, 200);

		for (const kind of ["side-by-side", "cascade", "bento-grid"] as const) {
			const res = await composeMockup(
				[
					{ imageBuffer: imgA, caption: "Step 1" },
					{ imageBuffer: imgB, caption: "Step 2" },
					{ ansiText: "\u001b[36mDone\u001b[0m", caption: "CLI" },
				],
				{
					layout: { kind },
					canvas: { preset: "bento-2x2" },
				},
			);
			expect(Array.from(res.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);
			const meta = await sharp(res.pngBuffer).metadata();
			expect(meta.width).toBe(1600);
			expect(meta.height).toBe(1000);
		}

		await expectAsyncErrorCode(() => composeMockup([]), "VALIDATION_ERROR");
		await expectAsyncErrorCode(
			() =>
				composeMockup([
					{ imageBuffer: imgA },
					{ imageBuffer: imgB },
					{ imageBuffer: imgC },
					{ imageBuffer: imgA },
					{ imageBuffer: imgB },
				]),
			"VALIDATION_ERROR",
		);
	});

	it("renders 1600x500 hero banner with Satori vector typography and sanitized SVG or Buffer icon", async () => {
		const iconSvg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="#6366f1"/></svg>';
		const res = await renderHeroBanner(
			{
				typography: {
					badge: "v0.1.0",
					title: "shotgraft",
					subtitle: "Deterministic local mockup engine",
					position: "top",
				},
			},
			{ iconSvg },
		);
		expect(res.width).toBe(1600);
		expect(res.height).toBe(500);
		expect(res.svgString).toContain("<path");
		const meta = await sharp(res.pngBuffer).metadata();
		expect(meta.width).toBe(1600);
		expect(meta.height).toBe(500);

		const iconBuf = await makeSyntheticPng(64, 64);
		const iconOnlyRes = await renderHeroBanner({}, { iconBuffer: iconBuf });
		expect(iconOnlyRes.svgString).toContain("data:image/png;base64,");
		expect(Array.from(iconOnlyRes.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);
	});

	it("renders frame.style none with rounded corners and pixelRatio 2 with 3D perspective", async () => {
		const inputPng = await makeSyntheticPng(320, 200);
		const rounded = await renderMockup(inputPng, {
			frame: { style: "none", cornerRadius: 24, borderRing: true },
			shadow: { preset: "soft", intensity: 1 },
		});
		expect(Array.from(rounded.pngBuffer.subarray(0, 8))).toEqual(PNG_MAGIC);

		const retina3d = await renderMockup(inputPng, {
			canvas: { preset: "og-card", pixelRatio: 2 },
			perspective: { preset: "tilt-right" },
		});
		const meta = await sharp(retina3d.pngBuffer).metadata();
		expect(meta.width).toBe(2400);
		expect(meta.height).toBe(1260);
	});

	it("renders dark/light pair with GitHub <picture> Markdown and sorted canonical JSON", async () => {
		const inputPng = await makeSyntheticPng(320, 200);
		const pair = await renderDarkLightPair(inputPng, {
			darkSrc: "docs/assets/hero-dark.png",
			lightSrc: "docs/assets/hero-light.png",
			alt: 'Shotgraft "Preview" & Hero',
		});

		expect(pair.dark.resolvedSpec.theme).toBe("dark");
		expect(pair.light.resolvedSpec.theme).toBe("light");
		expect(pair.dark.resolvedSpec.frame.style).toBe("macos-dark");
		expect(pair.light.resolvedSpec.frame.style).toBe("macos-light");
		expect(pair.dark.pngBuffer.equals(pair.light.pngBuffer)).toBe(false);
		expect(pair.pictureMarkdown).toContain("<picture>");
		expect(pair.pictureMarkdown).toContain(
			'media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.png"',
		);
		expect(pair.pictureMarkdown).toContain(
			'media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.png"',
		);
		expect(pair.pictureMarkdown).toContain("&quot;Preview&quot; &amp; Hero");

		const md = generatePictureMarkdown("a-dark.png", "a-light.png", "Demo");
		expect(md).toContain("<picture>");
		expect(canonicalizeShotSpecJson({ b: 1, a: { d: 2, c: 3 } })).toBe(
			'{\n  "a": {\n    "c": 3,\n    "d": 2\n  },\n  "b": 1\n}\n',
		);
	});

	it("meets warm 2D (<= 200 ms) and warm 3D (<= 500 ms local / <= 1000 ms CI) targets on 1920x1080 input", async () => {
		const input1080p = await makeSyntheticPng(1920, 1080);

		// Warmup
		await renderMockup(input1080p, { perspective: { preset: "none" } });
		const r2d = await renderMockup(input1080p, {
			perspective: { preset: "none" },
		});
		expect(r2d.durationMs).toBeLessThanOrEqual(200);

		// Warmup 3D
		await renderMockup(input1080p, { perspective: { preset: "tilt-left" } });
		const r3d = await renderMockup(input1080p, {
			perspective: { preset: "tilt-left" },
		});
		const limit3d = process.env.CI ? 1000 : 500;
		expect(r3d.durationMs).toBeLessThanOrEqual(limit3d);
	});

	it("keeps user screenshot pixels unobstructed across all 13 FrameStyle values while rendering front chrome overlays", async () => {
		const redPng = await sharp({
			create: {
				width: 400,
				height: 300,
				channels: 4,
				background: { r: 255, g: 0, b: 0, alpha: 1 },
			},
		})
			.png()
			.toBuffer();

		for (const style of FRAME_STYLES) {
			const res = await renderMockup(redPng, {
				frame: { style },
				background: { preset: "obsidian-matte" },
			});
			const { data, info } = await sharp(res.pngBuffer)
				.ensureAlpha()
				.raw()
				.toBuffer({ resolveWithObject: true });

			if (style === "split-diff") {
				const leftX = Math.floor(info.width * 0.4);
				const midY = Math.floor(info.height / 2);
				const leftIdx = (midY * info.width + leftX) * 4;
				expect(
					data[leftIdx],
					`${style} left interior R`,
				).toBeGreaterThanOrEqual(245);
				expect(
					data[leftIdx + 1],
					`${style} left interior G`,
				).toBeLessThanOrEqual(10);
				expect(
					data[leftIdx + 2],
					`${style} left interior B`,
				).toBeLessThanOrEqual(10);
				expect(data[leftIdx + 3], `${style} left interior A`).toBe(255);

				const centerX = Math.floor(info.width / 2);
				const centerIdx = (midY * info.width + centerX) * 4;
				expect(
					data[centerIdx],
					`${style} split divider must render on top`,
				).toBeLessThan(240);
			} else {
				const cx = Math.floor(info.width / 2);
				const cy = Math.floor(info.height / 2);
				const idx = (cy * info.width + cx) * 4;
				expect(data[idx], `${style} center R`).toBeGreaterThanOrEqual(245);
				expect(data[idx + 1], `${style} center G`).toBeLessThanOrEqual(10);
				expect(data[idx + 2], `${style} center B`).toBeLessThanOrEqual(10);
				expect(data[idx + 3], `${style} center A`).toBe(255);
			}

			if (style === "phone-pro") {
				// padding=64, bezelPad=14, sensorCutout at y = 64 + 14 + 8..24 -> y = 94
				const sensorX = Math.floor(info.width / 2);
				const sensorY = 94;
				const sensorIdx = (sensorY * info.width + sensorX) * 4;
				expect(data[sensorIdx], "phone-pro sensor R").toBeLessThan(40);
				expect(data[sensorIdx + 1], "phone-pro sensor G").toBeLessThan(40);
				expect(data[sensorIdx + 2], "phone-pro sensor B").toBeLessThan(40);
			}
		}

		// Verify asymmetric corner masking (topCornerRadius=0, bottomCornerRadius=24) on headed frame
		// redPng (400x300) aspect-fits inside (1472x734) -> contentW = 979, contentX = 64 + Math.round((1472 - 979) / 2) = 311
		const roundedMac = await renderMockup(redPng, {
			frame: { style: "macos-dark", cornerRadius: 24 },
			background: { preset: "obsidian-matte" },
		});
		const { data: macData, info: macInfo } = await sharp(roundedMac.pngBuffer)
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
		// Outer bottom-left corner pixel (311, 835) is outside the 24px rounded bottom corner
		const cornerIdx = ((macInfo.height - 65) * macInfo.width + 311) * 4;
		expect(macData[cornerIdx]).toBeLessThan(40);
		// Pixel inside the rounded bottom edge (311 + 28, 835 - 2) is red screenshot content
		const insideIdx = ((macInfo.height - 67) * macInfo.width + 339) * 4;
		expect(macData[insideIdx]).toBeGreaterThanOrEqual(245);
	});

	it("preserves top-bar pixels without cropping on 16:9 screenshots and renders ansiText slots inside mixed composeMockup", async () => {
		const barSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">
			<rect width="1280" height="720" fill="#0000ff"/>
			<rect width="1280" height="24" fill="#00ff00"/>
		</svg>`;
		const barPng = await sharp(Buffer.from(barSvg)).png().toBuffer();

		for (const style of ["macos-dark", "browser-arc"] as const) {
			const res = await renderMockup(barPng, {
				frame: { style },
				background: { preset: "obsidian-matte" },
			});
			const { data, info } = await sharp(res.pngBuffer)
				.ensureAlpha()
				.raw()
				.toBuffer({ resolveWithObject: true });
			const headerH = style === "browser-arc" ? 44 : 38;
			const topContentY = 64 + headerH + 2;
			const midX = Math.floor(info.width / 2);
			const idx = (topContentY * info.width + midX) * 4;
			expect(
				data[idx + 1],
				`${style} top-bar green preserved`,
			).toBeGreaterThanOrEqual(240);
			expect(data[idx], `${style} top-bar R low`).toBeLessThan(30);
		}

		const mixed = await composeMockup(
			[
				{ imageBuffer: barPng, caption: "UI" },
				{ ansiText: "\u001b[32mREADY\u001b[0m", caption: "CLI" },
			],
			{ layout: { kind: "bento-grid" } },
		);
		expect(mixed.svgString).toContain("READY");
		expect(mixed.svgString).toContain("<tspan");
	});

	it("classifies > 4096x4096 canvas schema violations as PIXEL_LIMIT_EXCEEDED (exit 3)", async () => {
		const inputPng = await makeSyntheticPng(160, 100);
		await expectAsyncErrorCode(
			() =>
				renderMockup(inputPng, {
					canvas: {
						preset: "custom",
						width: 2400,
						height: 1200,
						pixelRatio: 2,
					},
				}),
			"PIXEL_LIMIT_EXCEEDED",
		);
		await expectAsyncErrorCode(
			() =>
				renderMockup(inputPng, {
					canvas: { preset: "custom", width: 5000, height: 1000 },
				}),
			"PIXEL_LIMIT_EXCEEDED",
		);
	});

	it("preserves crisp 2px high-contrast black borders under tilt-left at 1600x900 without 560px downscale blur", async () => {
		const cardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720">
			<rect width="1280" height="720" fill="#ffffff"/>
			<rect x="639" y="100" width="2" height="520" fill="#000000"/>
			<rect x="240" y="359" width="800" height="2" fill="#000000"/>
		</svg>`;
		const cardPng = await sharp(Buffer.from(cardSvg)).png().toBuffer();

		const res = await renderMockup(cardPng, {
			canvas: { preset: "readme-preview", pixelRatio: 1, padding: 64 },
			frame: { style: "none", cornerRadius: 0 },
			background: { preset: "obsidian-matte" },
			perspective: { preset: "tilt-left" },
			shadow: { preset: "none" },
		});

		const { data, info } = await sharp(res.pngBuffer)
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });

		// Scan a horizontal band across the interior center to find the warped 2px vertical black line
		const midY = Math.floor(info.height / 2);
		let minVertLum = 255;
		for (let x = 600; x <= 960; x++) {
			const idx = (midY * info.width + x) * 4;
			const lum =
				((data[idx] ?? 255) + (data[idx + 1] ?? 255) + (data[idx + 2] ?? 255)) /
				3;
			if (lum < minVertLum) minVertLum = lum;
		}
		expect(
			minVertLum,
			`warped 2px vertical black line should stay crisp dark (got minLum=${minVertLum.toFixed(1)})`,
		).toBeLessThanOrEqual(35);

		// Scan a vertical band across the interior center to find the warped 2px horizontal black line
		const midX = Math.floor(info.width / 2);
		let minHorizLum = 255;
		for (let y = 320; y <= 580; y++) {
			const idx = (y * info.width + midX) * 4;
			const lum =
				((data[idx] ?? 255) + (data[idx + 1] ?? 255) + (data[idx + 2] ?? 255)) /
				3;
			if (lum < minHorizLum) minHorizLum = lum;
		}
		expect(
			minHorizLum,
			`warped 2px horizontal black line should stay crisp dark (got minLum=${minHorizLum.toFixed(1)})`,
		).toBeLessThanOrEqual(35);
	});

	it.each([
		["the default spec", {}],
		[
			"fixed palette stops",
			{ background: { paletteStops: ["#000000", "#ffffff"] } },
		],
	])(
		"rejects an image that fails after its header with %s",
		async (_name, spec) => {
			const size = { width: 800, height: 600, channels: 3 as const };
			const noise = Buffer.alloc(800 * 600 * 3);
			for (let i = 0, seed = 1; i < noise.length; i++) {
				seed = (seed * 48271) % 2147483647;
				noise[i] = seed & 0xff;
			}
			const png = await sharp(noise, { raw: size }).png().toBuffer();
			const truncated = png.subarray(0, png.length / 2);

			const unhandled: unknown[] = [];
			const record = (reason: unknown) => unhandled.push(reason);
			process.on("unhandledRejection", record);
			try {
				await expectAsyncErrorCode(
					() => renderMockup(truncated, spec),
					"UNSUPPORTED_FORMAT",
				);
				// The slot decode runs alongside; let it finish failing.
				await expect(sharp(truncated).raw().toBuffer()).rejects.toThrow();
				await new Promise((resolve) => setImmediate(resolve));
			} finally {
				process.off("unhandledRejection", record);
			}
			expect(unhandled).toEqual([]);
		},
	);
});
