import { describe, expect, it } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import { ShotSpecSchema } from "../src/contracts/shot-spec.js";
import {
	buildSceneSvg,
	computeTypographyBox,
	getBundledFonts,
	renderTypographyOverlay,
} from "../src/index.js";
import { buildSceneSvgWithMeta } from "../src/templates/scene-builder.js";

const DUMMY_PNG_URI =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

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

function assertZeroExternalUrlsInSvg(svg: string): void {
	const withoutRootXmlns = svg.replace(
		/\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/g,
		"",
	);
	expect(withoutRootXmlns).not.toMatch(/https?:\/\//i);
}

describe("Bundled SIL OFL Font Loader (getBundledFonts)", () => {
	it("resolves all 3 OFL .ttf fonts, caches referentially, and verifies TTF magic bytes", () => {
		const first = getBundledFonts();
		const second = getBundledFonts();
		expect(first).toBe(second);

		expect(first.sansRegular.path).toMatch(/sans-regular\.ttf$/);
		expect(first.sansSemibold.path).toMatch(/sans-semibold\.ttf$/);
		expect(first.monoRegular.path).toMatch(/mono-regular\.ttf$/);
		expect(first.fontFiles).toHaveLength(3);
		expect(first.satoriFonts).toHaveLength(3);

		for (const asset of [
			first.sansRegular,
			first.sansSemibold,
			first.monoRegular,
		]) {
			const header = new Uint8Array(asset.data, 0, 4);
			expect(Array.from(header)).toEqual([0x00, 0x01, 0x00, 0x00]);
		}
	});
});

describe("Satori Flexbox Typography Overlay (renderTypographyOverlay)", () => {
	it("emits vector <path glyphs for badge, title, subtitle, and iconDataUri", async () => {
		const svg = await renderTypographyOverlay({
			typography: {
				badge: "v1.0.0",
				title: "shotgraft",
				subtitle: "Deterministic mockup engine",
				position: "top",
			},
			theme: "dark",
			width: 1200,
			height: 220,
			iconDataUri: DUMMY_PNG_URI,
		});

		expect(svg).toMatch(/^<svg\b/);
		expect(svg).toContain("<path");
		expect(svg).toContain("</svg>");
	});

	it("returns empty string without invoking Satori when no text or icon is present", async () => {
		const svg = await renderTypographyOverlay({
			typography: { position: "top" },
			theme: "light",
			width: 1200,
			height: 200,
		});
		expect(svg).toBe("");
	});

	it("rejects https:// iconDataUri with EXTERNAL_RESOURCE_BLOCKED", async () => {
		await expectAsyncErrorCode(
			() =>
				renderTypographyOverlay({
					typography: { title: "Demo", position: "top" },
					theme: "dark",
					width: 800,
					height: 200,
					iconDataUri: "https://evil.example/icon.png",
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);
	});

	it("rejects non-positive or non-finite dimensions with VALIDATION_ERROR", async () => {
		await expectAsyncErrorCode(
			() =>
				renderTypographyOverlay({
					typography: { title: "Demo", position: "top" },
					theme: "dark",
					width: 0,
					height: 200,
				}),
			"VALIDATION_ERROR",
		);
		await expectAsyncErrorCode(
			() =>
				renderTypographyOverlay({
					typography: { title: "Demo", position: "top" },
					theme: "dark",
					width: 800,
					height: Number.NaN,
				}),
			"VALIDATION_ERROR",
		);
	});
});

describe("Browser-Portable Scene Builder (buildSceneSvg)", () => {
	const baseSpec = ShotSpecSchema.parse({
		theme: "dark",
		canvas: { preset: "readme-preview", padding: 64, pixelRatio: 1 },
		frame: { style: "macos-dark", title: "App" },
		background: { preset: "auto-mesh" },
		grain: { enabled: true, numOctaves: 3, seed: 42 },
		shadow: { preset: "studio", intensity: 1.0 },
	});

	it("produces deterministic byte-identical SVG across all 5 LayoutKind values", () => {
		// 1. single (no typography)
		const singleInput = {
			spec: baseSpec,
			width: 1600,
			height: 900,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
		};
		const singleA = buildSceneSvg(singleInput);
		const singleB = buildSceneSvg(singleInput);
		expect(singleA).toBe(singleB);
		expect(singleA).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
		expect(singleA).toContain('width="1600" height="900"');
		expect(singleA).toContain('id="clip-main"');
		assertZeroExternalUrlsInSvg(singleA);

		// 2. hero-banner (pure typography fallback + 1-slot split hero)
		const heroSpec = ShotSpecSchema.parse({
			...baseSpec,
			canvas: { preset: "readme-hero" },
			layout: { kind: "hero-banner" },
			typography: {
				badge: "NEW",
				title: "shotgraft",
				subtitle: "Local-first mockup renderer",
				position: "left",
			},
		});
		const heroPure = buildSceneSvg({
			spec: heroSpec,
			width: 1600,
			height: 500,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [],
		});
		expect(heroPure).toContain("shotgraft");
		expect(heroPure).toContain("Local-first mockup renderer");
		assertZeroExternalUrlsInSvg(heroPure);

		const heroSplit = buildSceneSvg({
			spec: heroSpec,
			width: 1600,
			height: 500,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [{ id: "hero-shot", imageDataUri: DUMMY_PNG_URI }],
		});
		expect(heroSplit).toContain('id="clip-hero-shot"');
		assertZeroExternalUrlsInSvg(heroSplit);

		// 3. side-by-side
		const sbsSpec = ShotSpecSchema.parse({
			...baseSpec,
			layout: { kind: "side-by-side", gap: 32 },
		});
		const sbsSvg = buildSceneSvg({
			spec: sbsSpec,
			width: 1600,
			height: 900,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [
				{ id: "left", imageDataUri: DUMMY_PNG_URI, caption: "Before" },
				{ id: "right", imageDataUri: DUMMY_PNG_URI, caption: "After" },
			],
		});
		expect(sbsSvg).toContain('id="clip-left"');
		expect(sbsSvg).toContain('id="clip-right"');
		expect(sbsSvg).toContain("Before");
		expect(sbsSvg).toContain("After");
		assertZeroExternalUrlsInSvg(sbsSvg);

		// 4. cascade
		const cascadeSpec = ShotSpecSchema.parse({
			...baseSpec,
			layout: { kind: "cascade", gap: 24 },
		});
		const cascadeSvg = buildSceneSvg({
			spec: cascadeSpec,
			width: 1600,
			height: 900,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [
				{ id: "c0", imageDataUri: DUMMY_PNG_URI },
				{ id: "c1", imageDataUri: DUMMY_PNG_URI },
				{ id: "c2", imageDataUri: DUMMY_PNG_URI },
			],
		});
		expect(cascadeSvg).toContain('id="clip-c0"');
		expect(cascadeSvg).toContain('id="clip-c1"');
		expect(cascadeSvg).toContain('id="clip-c2"');
		assertZeroExternalUrlsInSvg(cascadeSvg);

		// 5. bento-grid (3-slot asymmetric and 4-slot 2x2)
		const bentoSpec = ShotSpecSchema.parse({
			...baseSpec,
			canvas: { preset: "bento-2x2" },
			layout: { kind: "bento-grid", gap: 24, columns: 2 },
		});
		const bento3 = buildSceneSvg({
			spec: bentoSpec,
			width: 1600,
			height: 1000,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [
				{ id: "b0", imageDataUri: DUMMY_PNG_URI },
				{ id: "b1", imageDataUri: DUMMY_PNG_URI },
				{ id: "b2", imageDataUri: DUMMY_PNG_URI },
			],
		});
		expect(bento3).toContain('id="clip-b0"');
		expect(bento3).toContain('id="clip-b2"');

		const bento4 = buildSceneSvg({
			spec: bentoSpec,
			width: 1600,
			height: 1000,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [
				{ id: "q0", imageDataUri: DUMMY_PNG_URI },
				{ id: "q1", imageDataUri: DUMMY_PNG_URI },
				{ id: "q2", imageDataUri: DUMMY_PNG_URI },
				{ id: "q3", imageDataUri: DUMMY_PNG_URI },
			],
		});
		expect(bento4).toContain('id="clip-q3"');
		assertZeroExternalUrlsInSvg(bento4);
	});

	it("clamps numOctaves <= 9 and enforces pixel dimension and dangerous SVG guards", () => {
		const clamped = buildSceneSvg({
			spec: {
				...baseSpec,
				grain: { ...baseSpec.grain, numOctaves: 25 },
			},
			width: 1200,
			height: 800,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
		});
		expect(clamped).toContain('numOctaves="9"');
		expect(clamped).not.toContain('numOctaves="25"');

		expectSyncErrorCode(
			() =>
				buildSceneSvg({
					spec: baseSpec,
					width: 5000,
					height: 900,
					paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
					slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
				}),
			"PIXEL_LIMIT_EXCEEDED",
		);

		expectSyncErrorCode(
			() =>
				buildSceneSvg({
					spec: baseSpec,
					width: 1200,
					height: 800,
					paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
					slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
					typographySvg:
						'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);

		expectSyncErrorCode(
			() =>
				buildSceneSvg({
					spec: baseSpec,
					width: 1200,
					height: 800,
					paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
					slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
					typographySvg:
						'<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/a.png"/></svg>',
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);

		expectSyncErrorCode(
			() =>
				buildSceneSvg({
					spec: baseSpec,
					width: 1200,
					height: 800,
					paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
					slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
					typographySvg:
						'<svg xmlns="http://www.w3.org/2000/svg"><image href="&#x68;ttps://evil.example/a.png"/></svg>',
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);

		expectSyncErrorCode(
			() =>
				buildSceneSvg({
					spec: baseSpec,
					width: 1200,
					height: 800,
					paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
					slots: [{ id: "main", imageDataUri: DUMMY_PNG_URI }],
					typographySvg:
						'<svg xmlns="http://www.w3.org/2000/svg"><image href="//evil.example/a.png"/></svg>',
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);
	});

	it("computes valid typography box dimensions for top, left, and bottom positions", () => {
		const topSpec = ShotSpecSchema.parse({
			...baseSpec,
			typography: { title: "Title", position: "top" },
		});
		const box = computeTypographyBox(topSpec, 1600, 900, 1);
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.width).toBeGreaterThan(0);
		expect(box.height).toBeGreaterThan(0);
	});

	it("aspect-fits portrait bezels when SceneSlot dimensions are provided and falls back to terminal-ghostty for ansiText slots", () => {
		const phoneSpec = ShotSpecSchema.parse({
			frame: { style: "phone-pro" },
		});
		const phoneMeta = buildSceneSvgWithMeta({
			spec: phoneSpec,
			width: 1600,
			height: 900,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [
				{
					id: "mobile",
					imageDataUri: DUMMY_PNG_URI,
					width: 390,
					height: 844,
				},
			],
		});
		const box = phoneMeta.slotBoxes[0]?.contentBox;
		expect(box).toBeDefined();
		expect(box?.width).toBeLessThan(420);
		const aspectRatio = (box?.width ?? 0) / (box?.height ?? 1);
		expect(Math.abs(aspectRatio - 390 / 844)).toBeLessThan(0.02);

		const macAnsiSpec = ShotSpecSchema.parse({
			frame: { style: "macos-dark" },
		});
		const ansiSvg = buildSceneSvg({
			spec: macAnsiSpec,
			width: 1600,
			height: 900,
			paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
			slots: [{ id: "term", ansiText: "\u001b[32mPASS\u001b[0m" }],
		});
		expect(ansiSvg).toContain("PASS");
		expect(ansiSvg).toContain("<tspan");
	});
});

describe("Cascade layout geometry", () => {
	const paletteStops = ["#0f172a", "#1e1b4b", "#4f46e5"];

	function cascadeBoxes(options: {
		canvas?: object;
		typography?: object;
		frame?: string;
		width: number;
		height: number;
		slotSize?: { width: number; height: number };
	}) {
		const spec = ShotSpecSchema.parse({
			canvas: options.canvas ?? { padding: 64 },
			layout: { kind: "cascade" },
			frame: { style: options.frame ?? "browser-arc" },
			typography: options.typography,
		});
		return buildSceneSvgWithMeta({
			spec,
			width: options.width,
			height: options.height,
			paletteStops,
			slots: Array.from({ length: 4 }, (_, i) => ({
				id: `c${i}`,
				imageDataUri: DUMMY_PNG_URI,
				...options.slotSize,
			})),
		}).slotBoxes.map((slot) => slot.contentBox);
	}

	it("keeps cards inside a small custom canvas", () => {
		for (const box of cascadeBoxes({
			canvas: { preset: "custom", width: 320, height: 200, padding: 64 },
			width: 320,
			height: 200,
		})) {
			expect(box.x + box.width).toBeLessThanOrEqual(320);
			expect(box.y + box.height).toBeLessThanOrEqual(200);
		}
	});

	it("keeps cards inside the canvas beside left typography", () => {
		for (const box of cascadeBoxes({
			canvas: { preset: "custom", width: 400, height: 300, padding: 0 },
			typography: { title: "Title", position: "left" },
			width: 400,
			height: 300,
		})) {
			expect(box.x + box.width).toBeLessThanOrEqual(400);
		}
	});

	it("keeps cards inside a heavily padded readme hero with top typography", () => {
		for (const box of cascadeBoxes({
			canvas: { preset: "readme-hero", padding: 200 },
			typography: { title: "Title", position: "top" },
			width: 1600,
			height: 500,
		})) {
			expect(box.y + box.height).toBeLessThanOrEqual(500);
		}
	});

	it("keeps narrow phone cards overlapping", () => {
		const boxes = cascadeBoxes({
			frame: "phone-pro",
			width: 1600,
			height: 500,
			slotSize: { width: 390, height: 844 },
		});
		boxes.slice(1).forEach((box, i) => {
			const previous = boxes[i] as (typeof boxes)[number];
			expect(box.x).toBeGreaterThan(previous.x);
			expect(box.x).toBeLessThan(previous.x + previous.width);
		});
	});

	it("keeps cards visibly offset with real image dimensions", () => {
		const boxes = cascadeBoxes({
			width: 1600,
			height: 900,
			slotSize: { width: 1440, height: 900 },
		});
		boxes.slice(1).forEach((box, i) => {
			const previous = boxes[i] as (typeof boxes)[number];
			expect(box.x - previous.x).toBeGreaterThanOrEqual(176);
			expect(box.y - previous.y).toBeGreaterThanOrEqual(92);
		});
	});

	it("offsets every card by at least 12% of the usable area and stays inside the padding", () => {
		const spec = ShotSpecSchema.parse({
			canvas: { padding: 64 },
			layout: { kind: "cascade" },
			frame: { style: "browser-arc" },
		});

		for (const count of [2, 3, 4]) {
			const { slotBoxes } = buildSceneSvgWithMeta({
				spec,
				width: 1600,
				height: 900,
				paletteStops: ["#0f172a", "#1e1b4b", "#4f46e5"],
				slots: Array.from({ length: count }, (_, i) => ({
					id: `c${i}`,
					imageDataUri: DUMMY_PNG_URI,
				})),
			});
			expect(slotBoxes).toHaveLength(count);

			slotBoxes.forEach(({ contentBox }, i) => {
				expect(contentBox.x).toBeGreaterThanOrEqual(64);
				expect(contentBox.y).toBeGreaterThanOrEqual(64);
				expect(contentBox.x + contentBox.width).toBeLessThanOrEqual(1536);
				expect(contentBox.y + contentBox.height).toBeLessThanOrEqual(836);

				const previous = slotBoxes[i - 1]?.contentBox;
				if (previous) {
					expect(contentBox.x - previous.x).toBeGreaterThanOrEqual(176);
					expect(contentBox.y - previous.y).toBeGreaterThanOrEqual(92);
				}
			});
		}
	});
});
