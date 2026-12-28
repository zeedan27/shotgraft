import { describe, expect, it } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	BACKGROUND_PRESETS,
	FRAME_STYLES,
	SHADOW_PRESETS,
	ShotSpecSchema,
} from "../src/contracts/shot-spec.js";
import {
	buildBackgroundSvg,
	buildGrainSvg,
	buildShadowDef,
	clampGrainOctaves,
	renderBezel,
} from "../src/templates/index.js";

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

describe("Clean-room SVG bezels (13 FrameStyle values)", () => {
	const dummyPngUri =
		"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

	it("renders all 13 FrameStyle values with valid contentBox and unique clipIds", () => {
		for (const style of FRAME_STYLES) {
			const res = renderBezel({
				id: `slot-${style}`,
				frame: {
					style,
					cornerRadius: 16,
					borderRing: true,
					title: "Demo Window",
					url: "localhost:3000",
					splitLabels: { left: "Before", right: "After" },
				},
				theme: "dark",
				x: 100,
				y: 80,
				width: 600,
				height: 400,
				contentDataUri: dummyPngUri,
				ansiText: "\x1b[32mhello\x1b[0m",
			});

			expect(res.body.length).toBeGreaterThan(20);
			expect(res.contentBox.width).toBeGreaterThan(0);
			expect(res.contentBox.height).toBeGreaterThan(0);
			expect(res.body).not.toMatch(/https?:\/\//i);
			if (style !== "none") {
				expect(res.defs).toContain(`clip-slot-${style}`);
			}
		}
	});

	it("escapes XML special characters in title, url, and splitLabels", () => {
		const win = renderBezel({
			id: "xss-title",
			frame: {
				style: "macos-dark",
				cornerRadius: 16,
				borderRing: true,
				title: `<script>alert("x")</script> & 'y'`,
			},
			theme: "dark",
			x: 0,
			y: 0,
			width: 800,
			height: 500,
			contentDataUri: dummyPngUri,
		});
		expect(win.body).not.toContain("<script>");
		expect(win.body).toContain(
			"&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;",
		);

		const browser = renderBezel({
			id: "xss-url",
			frame: {
				style: "browser-arc",
				cornerRadius: 16,
				borderRing: true,
				url: `https://example.com/?a=1&b="2"`,
			},
			theme: "dark",
			x: 0,
			y: 0,
			width: 800,
			height: 500,
			contentDataUri: dummyPngUri,
		});
		expect(browser.body).toContain("&amp;b=&quot;2&quot;");
	});

	it("renders split-diff custom labels and terminal ANSI SGR spans", () => {
		const split = renderBezel({
			id: "split-1",
			frame: {
				style: "split-diff",
				cornerRadius: 12,
				borderRing: true,
				splitLabels: { left: "v1.0", right: "v2.0" },
			},
			theme: "dark",
			x: 0,
			y: 0,
			width: 800,
			height: 500,
			contentDataUri: dummyPngUri,
		});
		expect(split.body).toContain("v1.0");
		expect(split.body).toContain("v2.0");

		for (const termStyle of ["terminal-ghostty", "terminal-macos"] as const) {
			const term = renderBezel({
				id: `term-${termStyle}`,
				frame: {
					style: termStyle,
					cornerRadius: 12,
					borderRing: true,
					title: "zsh",
				},
				theme: "dark",
				x: 0,
				y: 0,
				width: 720,
				height: 420,
				ansiText: "\x1b[1;32mPASS\x1b[0m ok",
			});
			expect(term.body).toContain("<text");
			expect(term.body).toContain("<tspan");
			expect(term.body).toContain('fill="#22c55e"');
			expect(term.body).toContain('font-weight="700"');
			expect(term.body).toContain("PASS");
		}
	});

	it("blocks external URLs in contentDataUri", () => {
		expectSyncErrorCode(
			() =>
				renderBezel({
					id: "bad-uri",
					frame: {
						style: "macos-dark",
						cornerRadius: 16,
						borderRing: true,
					},
					theme: "dark",
					x: 0,
					y: 0,
					width: 500,
					height: 300,
					contentDataUri: "https://evil.com/x.png",
				}),
			"EXTERNAL_RESOURCE_BLOCKED",
		);
	});

	it("renders an empty URL pill in browser frames when url and title are absent", () => {
		for (const style of ["browser-arc", "browser-chrome"] as const) {
			const res = renderBezel({
				id: `empty-${style}`,
				frame: { style, cornerRadius: 16, borderRing: true },
				theme: "dark",
				x: 0,
				y: 0,
				width: 800,
				height: 500,
				contentDataUri: dummyPngUri,
			});
			expect(res.body).not.toContain("localhost");
			expect(res.body).toContain('height="26" rx="8"');
			expect(res.body).not.toContain("<text");
		}
	});

	it("keeps url over title precedence and treats an empty url as blank", () => {
		const render = (text: { url?: string; title?: string }) =>
			renderBezel({
				id: "precedence",
				frame: {
					style: "browser-arc",
					cornerRadius: 16,
					borderRing: true,
					...text,
				},
				theme: "dark",
				x: 0,
				y: 0,
				width: 800,
				height: 500,
				contentDataUri: dummyPngUri,
			}).body;

		const both = render({ url: "example.test/app", title: "My App" });
		expect(both).toContain("example.test/app");
		expect(both).not.toContain("My App");
		expect(render({ title: "My App" })).toContain("My App");
		expect(render({ url: "", title: "My App" })).not.toContain("<text");
	});
});

describe("Backgrounds, clamped grain & shadows", () => {
	it("renders all 7 BackgroundPreset values deterministically", () => {
		const spec = ShotSpecSchema.parse({});
		for (const preset of BACKGROUND_PRESETS) {
			const bgA = buildBackgroundSvg(
				{ ...spec.background, preset },
				spec.theme,
				1600,
				900,
				["#0f172a", "#1e293b", "#6366f1"],
			);
			const bgB = buildBackgroundSvg(
				{ ...spec.background, preset },
				spec.theme,
				1600,
				900,
				["#0f172a", "#1e293b", "#6366f1"],
			);
			expect(bgA).toEqual(bgB);

			if (preset === "transparent") {
				expect(bgA.defs).toBe("");
				expect(bgA.body).toBe("");
			} else {
				expect(bgA.body.length).toBeGreaterThan(10);
			}

			if (preset === "dot-grid") {
				expect(bgA.defs).toContain("<pattern");
			}
			if (preset === "auto-mesh" || preset === "custom-gradient") {
				expect(bgA.defs).toContain("#6366f1");
			}
		}
	});

	it("clamps grain numOctaves 1..9 and uses 128x128 stitch pattern", () => {
		expect(clampGrainOctaves(25)).toBe(9);
		expect(clampGrainOctaves(0)).toBe(1);
		expect(clampGrainOctaves(3.9)).toBe(3);
		expect(clampGrainOctaves(Number.NaN)).toBe(3);

		const grain = buildGrainSvg(
			{
				enabled: true,
				opacity: 0.06,
				baseFrequency: 0.75,
				numOctaves: 99,
				seed: 42,
			},
			1600,
			900,
		);
		expect(grain.defs).toContain('numOctaves="9"');
		expect(grain.defs).toContain('seed="42"');
		expect(grain.defs).toContain("<pattern");
		expect(grain.defs).toContain('stitchTiles="stitch"');
		expect(grain.body).toContain('width="1600"');

		const disabled = buildGrainSvg(
			{
				enabled: false,
				opacity: 0.06,
				baseFrequency: 0.75,
				numOctaves: 3,
				seed: 42,
			},
			1600,
			900,
		);
		expect(disabled.defs).toBe("");
		expect(disabled.body).toBe("");
	});

	it("renders all 4 ShadowPreset values", () => {
		for (const preset of SHADOW_PRESETS) {
			const shadow = buildShadowDef({ preset, intensity: 1 }, "slot-shadow");
			if (preset === "none") {
				expect(shadow.defs).toBe("");
				expect(shadow.filterAttr).toBe("");
			} else {
				expect(shadow.defs).toContain('<filter id="slot-shadow"');
				expect(shadow.defs).toContain("<feDropShadow");
				expect(shadow.filterAttr).toBe(' filter="url(#slot-shadow)"');
			}
		}
	});
});
