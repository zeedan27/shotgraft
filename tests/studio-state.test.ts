import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { ShotSpecSchema } from "../src/contracts/shot-spec.js";
import { toRenderRequest } from "../src/studio/client/state/render-request.js";
import { stripCells } from "../src/studio/client/state/strip-cells.js";
import {
	frameUnavailableReason,
	initialStudioState,
	mockupName,
	STUDIO_TABS,
	type StudioAction,
	type StudioScreen,
	type StudioState,
	studioMode,
	studioReducer,
	tabDisabledReason,
} from "../src/studio/client/state/studio-state.js";
import { StudioSlotsSchema } from "../src/studio/contract.js";

const DEFAULT_SPEC = {
	schemaVersion: "1.0",
	theme: "dark",
	canvas: { preset: "readme-preview", padding: 64, pixelRatio: 1 },
	layout: { kind: "single", gap: 32, columns: 2 },
	frame: { style: "macos-dark", cornerRadius: 16, borderRing: true },
	background: { preset: "auto-mesh", angleDeg: 135, patternOpacity: 0.14 },
	grain: {
		enabled: true,
		opacity: 0.06,
		baseFrequency: 0.75,
		numOctaves: 3,
		seed: 42,
	},
	shadow: { preset: "studio", intensity: 1 },
	perspective: { preset: "none" },
};

const QUAD: [
	[number, number],
	[number, number],
	[number, number],
	[number, number],
] = [
	[0.1, 0.1],
	[0.9, 0.2],
	[0.9, 0.8],
	[0.1, 0.9],
];

function deepFreeze<T>(value: T): T {
	if (Array.isArray(value)) {
		for (const item of value) deepFreeze(item);
		Object.freeze(value);
	} else if (
		value !== null &&
		typeof value === "object" &&
		Object.getPrototypeOf(value) === Object.prototype
	) {
		for (const item of Object.values(value)) deepFreeze(item);
		Object.freeze(value);
	}
	return value;
}

// Every input is frozen, so a reducer that writes to one throws.
function run(state: StudioState, ...actions: StudioAction[]): StudioState {
	return actions.reduce(
		(current, action) => studioReducer(deepFreeze(current), deepFreeze(action)),
		state,
	);
}

const image = (id: string, name = `${id}.png`): StudioScreen => ({
	id,
	name,
	kind: "image",
	file: new Blob([id]),
});
const textScreen = (id: string, text = "$ ls"): StudioScreen => ({
	id,
	name: id,
	kind: "ansi-text",
	text,
});
const add = (...ids: string[]): StudioAction => ({
	type: "add-screens",
	screens: ids.map((id) => image(id)),
});
const withScreens = (...ids: string[]) => run(initialStudioState, add(...ids));
const headline = () => run(initialStudioState, { type: "start-headline" });
const ids = (state: StudioState) => state.screens.map((screen) => screen.id);
const opened = (input: unknown, ...screens: StudioScreen[]) =>
	run(initialStudioState, {
		type: "open-spec",
		spec: ShotSpecSchema.parse(input),
		screens,
	});

describe("initial state", () => {
	it("starts empty with the schema defaults", () => {
		expect(initialStudioState.spec).toEqual(DEFAULT_SPEC);
		expect(initialStudioState.screens).toEqual([]);
		expect(initialStudioState.headlineOnly).toBe(false);
		expect(initialStudioState.tab).toBe("frame");
		expect(initialStudioState.remembered).toEqual({
			browser: "browser-arc",
			palettes: {},
		});
		expect(studioMode(initialStudioState)).toBe("empty");
	});
});

describe("tabs", () => {
	it("lists the seven tabs", () => {
		expect(STUDIO_TABS).toEqual([
			"layout",
			"canvas",
			"frame",
			"background",
			"tilt",
			"shadow",
			"headline",
		]);
	});

	it("disables every tab when empty and ignores opening one", () => {
		for (const tab of STUDIO_TABS) {
			expect(tabDisabledReason(initialStudioState, tab)).toBe(
				"Add a screenshot first",
			);
		}
		const state = run(initialStudioState, { type: "open-tab", tab: "canvas" });
		expect(state).toBe(initialStudioState);
	});

	it("disables frame, tilt, and shadow for headline only", () => {
		const state = headline();
		expect(STUDIO_TABS.map((tab) => tabDisabledReason(state, tab))).toEqual([
			undefined,
			undefined,
			"Needs a screenshot or terminal text",
			undefined,
			"Needs a screenshot or terminal text",
			"Needs a screenshot or terminal text",
			undefined,
		]);
		expect(run(state, { type: "open-tab", tab: "frame" })).toBe(state);
		expect(run(state, { type: "open-tab", tab: "canvas" }).tab).toBe("canvas");
	});

	it("enables every tab with a screen", () => {
		const state = withScreens("a");
		for (const tab of STUDIO_TABS) {
			expect(tabDisabledReason(state, tab)).toBeUndefined();
		}
		expect(run(state, { type: "open-tab", tab: "frame" })).toBe(state);
	});
});

describe("screens and layout", () => {
	it("opens the Frame tab for the first screen and changes nothing else", () => {
		const state = withScreens("a");
		expect(studioMode(state)).toBe("screens");
		expect(state.tab).toBe("frame");
		expect(state.spec).toEqual(DEFAULT_SPEC);
	});

	it("turns headline only into a hero banner and back again", () => {
		const hero = headline();
		expect(studioMode(hero)).toBe("headline");
		expect(hero.tab).toBe("headline");
		expect(hero.spec.layout.kind).toBe("hero-banner");
		expect(hero.spec.canvas.preset).toBe("readme-hero");

		const first = run(hero, add("a"));
		expect(first.tab).toBe("frame");
		expect(first.headlineOnly).toBe(false);
		expect(first.spec).toEqual(DEFAULT_SPEC);
	});

	it("keeps a size the user chose when the first screen arrives", () => {
		const state = run(
			headline(),
			{ type: "choose-canvas", preset: "og-card" },
			add("a"),
		);
		expect(state.spec.canvas.preset).toBe("og-card");
		expect(state.spec.layout.kind).toBe("single");
	});

	it("ignores headline only when there are screens", () => {
		const state = withScreens("a");
		expect(run(state, { type: "start-headline" })).toBe(state);
	});

	it("does not reapply the headline defaults a second time", () => {
		const state = run(headline(), {
			type: "choose-canvas",
			preset: "readme-preview",
		});
		expect(run(state, { type: "start-headline" })).toBe(state);
	});

	it("switches to side-by-side at two screens, from one or from none", () => {
		expect(run(withScreens("a"), add("b")).spec.layout.kind).toBe(
			"side-by-side",
		);
		expect(withScreens("a", "b").spec.layout.kind).toBe("side-by-side");
		expect(run(headline(), add("a", "b")).spec.layout.kind).toBe(
			"side-by-side",
		);
	});

	it("keeps a multi-screen layout when a third screen arrives", () => {
		const state = run(
			withScreens("a", "b"),
			{ type: "choose-layout", kind: "cascade" },
			add("c"),
		);
		expect(state.spec.layout.kind).toBe("cascade");
	});

	it("takes only the screens that fit in four places", () => {
		const state = run(withScreens("a", "b", "c"), add("d", "e"));
		expect(ids(state)).toEqual(["a", "b", "c", "d"]);
		expect(run(state, add("f"))).toBe(state);
		expect(run(state, { type: "add-screens", screens: [] })).toBe(state);
	});

	it("removes 3, 2, 1, 0 and keeps the settings", () => {
		const three = run(
			withScreens("a", "b", "c"),
			{ type: "choose-layout", kind: "bento-grid" },
			{ type: "choose-shadow", preset: "soft" },
		);
		const two = run(three, { type: "remove-screen", id: "c" });
		expect(two.spec.layout.kind).toBe("bento-grid");
		const one = run(two, { type: "remove-screen", id: "b" });
		expect(one.spec.layout.kind).toBe("single");
		const none = run(one, { type: "remove-screen", id: "a" });
		expect(studioMode(none)).toBe("empty");
		expect(none.spec.shadow.preset).toBe("soft");
		expect(none.spec.layout.kind).toBe("single");
	});

	it("replaces a screen in place", () => {
		const state = run(withScreens("a", "b"), {
			type: "replace-screen",
			id: "a",
			screen: textScreen("t"),
		});
		expect(ids(state)).toEqual(["t", "b"]);
	});

	it("moves screens and stops at either end", () => {
		const state = withScreens("a", "b", "c");
		const move = (id: string, to: number) =>
			run(state, { type: "move-screen", id, to });
		expect(ids(move("a", 2))).toEqual(["b", "c", "a"]);
		expect(ids(move("c", 0))).toEqual(["c", "a", "b"]);
		expect(ids(move("a", 99))).toEqual(["b", "c", "a"]);
		expect(ids(move("c", -5))).toEqual(["c", "a", "b"]);
		expect(move("a", -1)).toBe(state);
		expect(move("c", 3)).toBe(state);
		expect(move("b", 1)).toBe(state);
	});

	it("sets captions and terminal text", () => {
		const state = run(initialStudioState, {
			type: "add-screens",
			screens: [image("a"), textScreen("t")],
		});
		const next = run(
			state,
			{ type: "set-caption", id: "a", caption: "Home" },
			{ type: "set-screen-text", id: "t", text: "$ pwd" },
		);
		expect(next.screens[0]?.caption).toBe("Home");
		expect(next.screens[1]).toMatchObject({ text: "$ pwd" });
		expect(run(next, { type: "set-caption", id: "a", caption: "Home" })).toBe(
			next,
		);
		expect(run(next, { type: "set-screen-text", id: "t", text: "$ pwd" })).toBe(
			next,
		);
		expect(run(next, { type: "set-screen-text", id: "a", text: "x" })).toBe(
			next,
		);
	});

	it("returns the same state for an unknown screen", () => {
		const state = withScreens("a");
		const actions: StudioAction[] = [
			{ type: "replace-screen", id: "z", screen: image("b") },
			{ type: "remove-screen", id: "z" },
			{ type: "move-screen", id: "z", to: 0 },
			{ type: "set-caption", id: "z", caption: "x" },
			{ type: "set-screen-text", id: "z", text: "x" },
		];
		for (const action of actions) expect(run(state, action)).toBe(state);
	});

	it("allows only the layouts that fit the number of screens", () => {
		const one = withScreens("a");
		for (const kind of ["side-by-side", "cascade", "bento-grid"] as const) {
			expect(run(one, { type: "choose-layout", kind })).toBe(one);
			expect(
				run(headline(), { type: "choose-layout", kind }).spec.layout.kind,
			).toBe("hero-banner");
		}
		expect(
			run(one, { type: "choose-layout", kind: "hero-banner" }).spec.layout.kind,
		).toBe("hero-banner");
		const two = withScreens("a", "b");
		for (const kind of ["single", "hero-banner"] as const) {
			expect(run(two, { type: "choose-layout", kind })).toBe(two);
		}
		expect(
			run(initialStudioState, { type: "choose-layout", kind: "hero-banner" }),
		).toBe(initialStudioState);
	});
});

describe("choices that survive switching away and back", () => {
	it("switches the macOS frame with the theme", () => {
		const light = run(withScreens("a"), { type: "set-theme", theme: "light" });
		expect(light.spec.theme).toBe("light");
		expect(light.spec.frame.style).toBe("macos-light");
		const dark = run(light, { type: "set-theme", theme: "dark" });
		expect(dark.spec.frame.style).toBe("macos-dark");
		expect(run(dark, { type: "set-theme", theme: "dark" })).toBe(dark);
	});

	it("leaves other frames alone when the theme changes", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-frame", style: "glass" },
			{ type: "set-theme", theme: "light" },
		);
		expect(state.spec.frame.style).toBe("glass");
	});

	it("remembers the browser name that was last asked for", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-frame", style: "browser-chrome" },
			{ type: "choose-frame", style: "glass" },
		);
		expect(state.remembered.browser).toBe("browser-chrome");
		const arc = run(state, { type: "choose-frame", style: "browser-arc" });
		expect(arc.spec.frame.style).toBe("browser-arc");
		expect(arc.remembered.browser).toBe("browser-arc");
		expect(run(arc, { type: "choose-frame", style: "browser-arc" })).toBe(arc);
	});

	it("removes the custom size elsewhere and restores the latest edit", () => {
		const custom = run(withScreens("a"), {
			type: "choose-canvas",
			preset: "custom",
		});
		expect(custom.spec.canvas).toEqual({
			preset: "custom",
			width: 1600,
			height: 900,
			padding: 64,
			pixelRatio: 1,
		});
		const wide = run(custom, {
			type: "edit",
			section: "canvas",
			values: { width: 4096, height: 1000 },
		});
		const preset = run(
			wide,
			{ type: "choose-canvas", preset: "og-card" },
			{ type: "edit", section: "canvas", values: { pixelRatio: 2 } },
		);
		expect(preset.spec.canvas).toEqual({
			preset: "og-card",
			padding: 64,
			pixelRatio: 2,
		});
		expect(ShotSpecSchema.safeParse(preset.spec).success).toBe(true);
		const back = run(preset, { type: "choose-canvas", preset: "custom" });
		expect(back.spec.canvas).toMatchObject({ width: 4096, height: 1000 });
		const again = run(
			back,
			{ type: "edit", section: "canvas", values: { width: 800 } },
			{ type: "choose-canvas", preset: "social-x" },
			{ type: "choose-canvas", preset: "custom" },
		);
		expect(again.spec.canvas).toMatchObject({ width: 800, height: 1000 });
	});

	it("starts Custom from the size in use", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-canvas", preset: "og-card" },
			{ type: "choose-canvas", preset: "custom" },
		);
		expect(state.spec.canvas).toMatchObject({ width: 1200, height: 630 });
		const override = run(
			opened({ canvas: { preset: "og-card", width: 1000 } }, image("a")),
			{ type: "choose-canvas", preset: "custom" },
		);
		expect(override.spec.canvas).toMatchObject({ width: 1200, height: 630 });
	});

	it("ignores a width or height edit outside Custom", () => {
		const state = withScreens("a");
		expect(
			run(state, { type: "edit", section: "canvas", values: { width: 800 } }),
		).toBe(state);
	});

	it("keeps colours per background", () => {
		const gradient = run(
			withScreens("a"),
			{ type: "choose-background", preset: "custom-gradient" },
			{
				type: "edit",
				section: "background",
				values: { paletteStops: ["#111111", "#222222"] },
			},
		);
		const mesh = run(gradient, {
			type: "choose-background",
			preset: "auto-mesh",
		});
		expect(mesh.spec.background).toEqual(DEFAULT_SPEC.background);
		const back = run(mesh, {
			type: "choose-background",
			preset: "custom-gradient",
		});
		expect(back.spec.background.paletteStops).toEqual(["#111111", "#222222"]);
		const latest = run(
			back,
			{
				type: "edit",
				section: "background",
				values: { paletteStops: ["#333333", "#444444", "#555555"] },
			},
			{ type: "choose-background", preset: "dot-grid" },
			{ type: "choose-background", preset: "custom-gradient" },
		);
		expect(latest.spec.background.paletteStops).toEqual([
			"#333333",
			"#444444",
			"#555555",
		]);
		expect(
			run(latest, { type: "choose-background", preset: "custom-gradient" }),
		).toBe(latest);
	});

	it("removes quad for a preset and restores it with From spec", () => {
		const state = opened(
			{ perspective: { preset: "tilt-left", quad: QUAD } },
			image("a"),
		);
		const preset = run(state, { type: "choose-tilt", preset: "tilt-left" });
		expect(preset.spec.perspective).toEqual({ preset: "tilt-left" });
		const back = run(preset, { type: "choose-tilt", preset: "from-spec" });
		expect(back.spec.perspective).toEqual({ preset: "tilt-left", quad: QUAD });
		expect(run(back, { type: "choose-tilt", preset: "from-spec" })).toBe(back);
	});

	it("ignores From spec when no quad was opened", () => {
		const state = withScreens("a");
		expect(run(state, { type: "choose-tilt", preset: "from-spec" })).toBe(
			state,
		);
		expect(run(state, { type: "choose-tilt", preset: "none" })).toBe(state);
	});
});

describe("other choices and edits", () => {
	it("keeps the shadow strength when the preset changes", () => {
		const state = run(
			withScreens("a"),
			{ type: "edit", section: "shadow", values: { intensity: 1.5 } },
			{ type: "choose-shadow", preset: "dramatic" },
		);
		expect(state.spec.shadow).toEqual({ preset: "dramatic", intensity: 1.5 });
		expect(run(state, { type: "choose-shadow", preset: "dramatic" })).toBe(
			state,
		);
	});

	it("edits each section", () => {
		const state = run(
			withScreens("a"),
			{ type: "edit", section: "layout", values: { gap: 40, columns: 3 } },
			{
				type: "edit",
				section: "frame",
				values: { title: "", url: "a.dev", borderRing: false },
			},
			{ type: "edit", section: "grain", values: { enabled: false, seed: 7 } },
			{ type: "edit", section: "typography", values: { title: "" } },
		);
		expect(state.spec.layout).toEqual({ kind: "single", gap: 40, columns: 3 });
		expect(state.spec.frame).toEqual({
			style: "macos-dark",
			cornerRadius: 16,
			borderRing: false,
			title: "",
			url: "a.dev",
		});
		expect(state.spec.grain).toMatchObject({ enabled: false, seed: 7 });
		expect(state.spec.typography).toEqual({ position: "top", title: "" });
	});

	it("returns the same state for an edit that changes nothing", () => {
		const state = withScreens("a");
		const actions: StudioAction[] = [
			{ type: "edit", section: "layout", values: { gap: 32 } },
			{ type: "edit", section: "frame", values: { title: undefined } },
			{ type: "edit", section: "typography", values: { title: undefined } },
			{ type: "choose-position", position: "top" },
			{ type: "choose-canvas", preset: "readme-preview" },
			{ type: "choose-layout", kind: "single" },
			{ type: "choose-frame", style: "macos-dark" },
		];
		for (const action of actions) expect(run(state, action)).toBe(state);
	});

	it("moves the headline", () => {
		const state = run(headline(), {
			type: "choose-position",
			position: "left",
		});
		expect(state.spec.typography).toEqual({ position: "left" });
	});
});

describe("opened spec", () => {
	const input = {
		name: "launch",
		theme: "light",
		canvas: { preset: "custom", width: 1000, height: 600 },
		layout: { kind: "single" },
		frame: { style: "browser-chrome" },
		background: { preset: "dot-grid", paletteStops: ["#000000", "#ffffff"] },
		typography: { title: "Hi", iconPath: "icon.png" },
		inputs: [{ kind: "image", path: "a.png" }],
	};

	it("drops inputs and keeps every other field", () => {
		const state = opened(input, image("a"), image("b"));
		expect("inputs" in state.spec).toBe(false);
		expect(state.spec).toEqual({
			...DEFAULT_SPEC,
			name: "launch",
			theme: "light",
			canvas: {
				preset: "custom",
				width: 1000,
				height: 600,
				padding: 64,
				pixelRatio: 1,
			},
			frame: { style: "browser-chrome", cornerRadius: 16, borderRing: true },
			background: {
				preset: "dot-grid",
				paletteStops: ["#000000", "#ffffff"],
				angleDeg: 135,
				patternOpacity: 0.14,
			},
			typography: { title: "Hi", iconPath: "icon.png", position: "top" },
		});
		expect(state.tab).toBe("frame");
		expect(state.headlineOnly).toBe(false);
		expect(state.remembered).toEqual({
			browser: "browser-chrome",
			customSize: { width: 1000, height: 600 },
			palettes: { "dot-grid": ["#000000", "#ffffff"] },
		});
	});

	it("opens as headline only without screens", () => {
		const state = opened({});
		expect(studioMode(state)).toBe("headline");
		expect(state.tab).toBe("headline");
		expect(state.spec).toEqual(DEFAULT_SPEC);
	});

	it("resets everything remembered from earlier work", () => {
		const before = run(
			withScreens("a"),
			{ type: "choose-frame", style: "browser-chrome" },
			{ type: "choose-canvas", preset: "custom" },
			{ type: "choose-canvas", preset: "og-card" },
		);
		const state = run(before, {
			type: "open-spec",
			spec: ShotSpecSchema.parse({}),
			screens: [image("b")],
		});
		expect(state.remembered).toEqual({
			browser: "browser-arc",
			palettes: {},
		});
	});

	it("keeps a layout that hides screens until the user changes it", () => {
		const two = opened({ layout: { kind: "single" } }, image("a"), image("b"));
		expect(two.spec.layout.kind).toBe("single");
		const three = run(two, add("c"));
		expect(three.spec.layout.kind).toBe("single");
		expect(
			run(three, { type: "choose-layout", kind: "cascade" }).spec.layout.kind,
		).toBe("cascade");
	});
});

describe("mockup name", () => {
	const named = (name: string) =>
		mockupName(
			run(initialStudioState, {
				type: "add-screens",
				screens: [textScreen("t"), image("a", name)],
			}),
		);

	it("prefers the spec name", () => {
		expect(mockupName(opened({ name: "launch" }, image("a")))).toBe("launch");
	});

	it("uses the first image file name without its last extension", () => {
		expect(named(" my.app.png ")).toBe("my.app");
		expect(named("shot.v2.final.jpeg")).toBe("shot.v2.final");
		expect(named("noext")).toBe("noext");
	});

	it("falls back without a usable image name", () => {
		expect(mockupName(initialStudioState)).toBe("shotgraft-mockup");
		expect(named(".png")).toBe("shotgraft-mockup");
		expect(named("   .png")).toBe("shotgraft-mockup");
	});

	it("cuts to 80 units without splitting a surrogate pair", () => {
		expect(named(`${"a".repeat(90)}.png`)).toBe("a".repeat(80));
		expect(named(`${"a".repeat(79)}\u{1F600}.png`)).toBe("a".repeat(79));
		expect(named(`${"a".repeat(78)}\u{1F600}b.png`)).toBe(
			`${"a".repeat(78)}\u{1F600}`,
		);
	});
});

describe("render request", () => {
	it("is null when empty", () => {
		expect(toRenderRequest(initialStudioState)).toBeNull();
	});

	it("sends the full spec without slots for headline only", () => {
		expect(toRenderRequest(deepFreeze(headline()))).toEqual({
			spec: {
				...DEFAULT_SPEC,
				canvas: { preset: "readme-hero", padding: 64, pixelRatio: 1 },
				layout: { kind: "hero-banner", gap: 32, columns: 2 },
			},
			slots: [],
			images: [],
		});
	});

	it("lists slots and image files in screen order", () => {
		const first = image("a");
		const last = image("b");
		const state = run(initialStudioState, {
			type: "add-screens",
			screens: [
				{ ...first, caption: "Home" },
				{ ...textScreen("t", "$ ls"), caption: "" },
				last,
			],
		});
		const request = toRenderRequest(deepFreeze(state));
		expect(request?.slots).toStrictEqual([
			{ kind: "image", caption: "Home" },
			{ kind: "ansi-text", text: "$ ls" },
			{ kind: "image" },
		]);
		expect(request?.images).toHaveLength(2);
		expect(request?.images[0]).toBe((first as { file: Blob }).file);
		expect(request?.images[1]).toBe((last as { file: Blob }).file);
	});

	it("leaves out the caption of a single screen", () => {
		const state = run(withScreens("a"), {
			type: "set-caption",
			id: "a",
			caption: "Home",
		});
		expect(toRenderRequest(state)?.slots).toStrictEqual([{ kind: "image" }]);
	});

	it("leaves out empty headline fields, iconPath, and inputs", () => {
		const state = opened(
			{ typography: { iconPath: "i.png", position: "left" } },
			image("a"),
		);
		const bare = toRenderRequest(deepFreeze(state));
		expect(bare?.spec).toStrictEqual(DEFAULT_SPEC);

		const titled = run(state, {
			type: "edit",
			section: "typography",
			values: { badge: "", title: "Hi", subtitle: "" },
		});
		expect(toRenderRequest(titled)?.spec.typography).toStrictEqual({
			title: "Hi",
			position: "left",
		});
		expect(titled.spec.typography).toMatchObject({
			badge: "",
			iconPath: "i.png",
		});
	});

	it("fills empty split labels but sends an empty title and address", () => {
		const state = run(withScreens("a", "b"), {
			type: "edit",
			section: "frame",
			values: { splitLabels: { left: "", right: "" }, title: "", url: "" },
		});
		expect(toRenderRequest(deepFreeze(state))?.spec.frame).toStrictEqual({
			style: "macos-dark",
			cornerRadius: 16,
			borderRing: true,
			title: "",
			url: "",
			splitLabels: { left: "Before", right: "After" },
		});
		expect(state.spec.frame.splitLabels).toEqual({ left: "", right: "" });
		const named = run(state, {
			type: "edit",
			section: "frame",
			values: { splitLabels: { left: "Old", right: "" } },
		});
		expect(toRenderRequest(named)?.spec.frame?.splitLabels).toEqual({
			left: "Old",
			right: "After",
		});
	});

	it("builds slots the server accepts", () => {
		const request = toRenderRequest(withScreens("a", "b", "c", "d"));
		expect(StudioSlotsSchema.safeParse(request?.slots).success).toBe(true);
		expect(ShotSpecSchema.safeParse(request?.spec).success).toBe(true);
	});
});

describe("strip cells", () => {
	const cells = (state: StudioState, tab: (typeof STUDIO_TABS)[number]) =>
		stripCells(tab, deepFreeze(state));
	const cellIds = (state: StudioState, tab: (typeof STUDIO_TABS)[number]) =>
		cells(state, tab).map((cell) => cell.id);
	const chosen = (state: StudioState, tab: (typeof STUDIO_TABS)[number]) =>
		cells(state, tab)
			.filter((cell) => cell.chosen)
			.map((cell) => cell.id);
	const cell = (
		state: StudioState,
		tab: (typeof STUDIO_TABS)[number],
		id: string,
	) => {
		const found = cells(state, tab).find((item) => item.id === id);
		if (!found) throw new Error(`no cell ${id}`);
		return found;
	};
	const titled = (state: StudioState) =>
		run(state, {
			type: "edit",
			section: "typography",
			values: { title: "Hi" },
		});

	it("has no cells for a disabled tab", () => {
		for (const tab of STUDIO_TABS) {
			expect(cells(initialStudioState, tab)).toEqual([]);
		}
		for (const tab of ["frame", "tilt", "shadow"] as const) {
			expect(cells(headline(), tab)).toEqual([]);
		}
	});

	it("lists each tab in the contract order with CLI names", () => {
		const state = withScreens("a");
		expect(cellIds(state, "layout")).toEqual([
			"single",
			"hero-banner",
			"side-by-side",
			"cascade",
			"bento-grid",
		]);
		expect(cellIds(state, "canvas")).toEqual([
			"readme-hero",
			"readme-preview",
			"og-card",
			"bento-2x2",
			"social-x",
			"custom",
		]);
		expect(cellIds(state, "frame")).toEqual([
			"none",
			"macos-dark",
			"macos-light",
			"glass",
			"browser",
			"terminal-ghostty",
			"terminal-macos",
			"vscode",
			"split-diff",
			"phone-pro",
			"android-pixel",
			"tablet",
		]);
		expect(cellIds(state, "background")).toEqual([
			"auto-mesh",
			"obsidian-matte",
			"archival-paper",
			"dot-grid",
			"cosmic-aurora",
			"transparent",
			"custom-gradient",
		]);
		expect(cellIds(state, "tilt")).toEqual([
			"none",
			"tilt-left",
			"tilt-right",
			"isometric-float",
		]);
		expect(cellIds(state, "shadow")).toEqual([
			"none",
			"soft",
			"studio",
			"dramatic",
		]);
		for (const item of cells(state, "canvas")) {
			expect(item.label).toBe(item.id);
		}
		expect(cell(state, "frame", "browser").label).toBe("Browser");
	});

	it("marks the cell that matches the draft", () => {
		const state = withScreens("a");
		expect(chosen(state, "layout")).toEqual(["single"]);
		expect(chosen(state, "canvas")).toEqual(["readme-preview"]);
		expect(chosen(state, "frame")).toEqual(["macos-dark"]);
		expect(chosen(state, "background")).toEqual(["auto-mesh"]);
		expect(chosen(state, "tilt")).toEqual(["none"]);
		expect(chosen(state, "shadow")).toEqual(["studio"]);
	});

	it("says why a layout does not fit", () => {
		const reasons = (state: StudioState) =>
			cells(state, "layout").map((item) => item.unavailableReason);
		const needs = "Needs two or more screens";
		const only = "Shows only one screen";
		const fewer = [undefined, undefined, needs, needs, needs];
		expect(reasons(withScreens("a"))).toEqual(fewer);
		expect(reasons(headline())).toEqual(fewer);
		expect(reasons(withScreens("a", "b"))).toEqual([
			only,
			only,
			undefined,
			undefined,
			undefined,
		]);
		for (const item of cells(withScreens("a"), "layout")) {
			expect(item.request === null).toBe(item.unavailableReason !== undefined);
		}
		const hidden = opened({}, image("a"), image("b"));
		expect(cell(hidden, "layout", "single")).toMatchObject({
			chosen: true,
			unavailableReason: only,
			request: null,
		});
	});

	it("crops frames and shadows to a corner", () => {
		const state = titled(withScreens("a"));
		const crops = STUDIO_TABS.map((tab) => [
			...new Set(cells(state, tab).map((item) => item.crop)),
		]);
		expect(crops).toEqual([
			["full"],
			["full"],
			["top-left"],
			["full"],
			["full"],
			["bottom-right"],
			["full"],
		]);
	});

	it("draws cells at 1x", () => {
		const state = run(withScreens("a"), {
			type: "edit",
			section: "canvas",
			values: { pixelRatio: 2 },
		});
		for (const tab of STUDIO_TABS) {
			for (const item of cells(titled(state), tab)) {
				if (item.request === null) continue;
				expect(item.request.spec.canvas?.pixelRatio).toBe(1);
			}
		}
	});

	it("fix 6: flattens only frame, background, and shadow cells", () => {
		const state = titled(
			run(withScreens("a"), { type: "choose-tilt", preset: "tilt-right" }),
		);
		const perspectives = (tab: (typeof STUDIO_TABS)[number]) =>
			cells(state, tab)
				.filter((item) => item.request !== null)
				.map((item) => item.request?.spec.perspective?.preset);
		for (const tab of ["frame", "background", "shadow"] as const) {
			expect(new Set(perspectives(tab))).toEqual(new Set(["none"]));
		}
		for (const tab of ["layout", "canvas", "headline"] as const) {
			expect(new Set(perspectives(tab))).toEqual(new Set(["tilt-right"]));
		}
		expect(perspectives("tilt")).toEqual([
			"none",
			"tilt-left",
			"tilt-right",
			"isometric-float",
		]);
	});

	it("builds a cell by selecting it, keeping every other field", () => {
		const state = run(withScreens("a"), {
			type: "edit",
			section: "frame",
			values: { title: "App", cornerRadius: 8 },
		});
		const glass = cell(state, "frame", "glass");
		expect(glass.select).toEqual({ type: "choose-frame", style: "glass" });
		expect(glass.request?.spec).toEqual({
			...DEFAULT_SPEC,
			frame: {
				style: "glass",
				cornerRadius: 8,
				borderRing: true,
				title: "App",
			},
		});
		expect(cell(state, "canvas", "custom").request?.spec.canvas).toEqual({
			preset: "custom",
			width: 1600,
			height: 900,
			padding: 64,
			pixelRatio: 1,
		});
	});

	it("shows remembered colours in the background cell", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-background", preset: "custom-gradient" },
			{
				type: "edit",
				section: "background",
				values: { paletteStops: ["#111111", "#222222"] },
			},
			{ type: "choose-background", preset: "auto-mesh" },
		);
		expect(
			cell(state, "background", "custom-gradient").request?.spec.background
				?.paletteStops,
		).toEqual(["#111111", "#222222"]);
		expect(
			cell(state, "background", "dot-grid").request?.spec.background,
		).not.toHaveProperty("paletteStops");
	});

	it("keeps the browser name of an opened spec in the Browser cell", () => {
		expect(cell(withScreens("a"), "frame", "browser").select).toEqual({
			type: "choose-frame",
			style: "browser-arc",
		});
		const state = opened({ frame: { style: "browser-chrome" } }, image("a"));
		expect(chosen(state, "frame")).toEqual(["browser"]);
		const other = run(state, { type: "choose-frame", style: "tablet" });
		expect(cell(other, "frame", "browser")).toMatchObject({
			chosen: false,
			select: { type: "choose-frame", style: "browser-chrome" },
		});
	});

	it("adds From spec to Tilt only after a quad was opened", () => {
		const state = opened({ perspective: { quad: QUAD } }, image("a"));
		expect(cellIds(state, "tilt")).toEqual([
			"none",
			"tilt-left",
			"tilt-right",
			"isometric-float",
			"from-spec",
		]);
		expect(chosen(state, "tilt")).toEqual(["from-spec"]);
		const fromSpec = cell(state, "tilt", "from-spec");
		expect(fromSpec.label).toBe("From spec");
		expect(fromSpec.request?.spec.perspective).toEqual({
			preset: "none",
			quad: QUAD,
		});
		const preset = run(state, { type: "choose-tilt", preset: "tilt-left" });
		expect(chosen(preset, "tilt")).toEqual(["tilt-left"]);
		expect(cell(preset, "tilt", "from-spec").request?.spec.perspective).toEqual(
			{ preset: "none", quad: QUAD },
		);
	});

	it("has headline positions only once there is text", () => {
		expect(cells(withScreens("a"), "headline")).toEqual([]);
		const blank = run(headline(), {
			type: "edit",
			section: "typography",
			values: { title: "" },
		});
		expect(cells(blank, "headline")).toEqual([]);
		const state = titled(headline());
		expect(cellIds(state, "headline")).toEqual(["top", "left", "bottom"]);
		expect(chosen(state, "headline")).toEqual(["top"]);
		expect(cell(state, "headline", "left").request?.spec.typography).toEqual({
			title: "Hi",
			position: "left",
		});
	});

	it("gives every available cell a request the engine accepts", () => {
		const states = [
			titled(withScreens("a")),
			titled(withScreens("a", "b", "c")),
			titled(headline()),
			opened({ perspective: { quad: QUAD } }, image("a")),
		];
		let checked = 0;
		for (const state of states) {
			for (const tab of STUDIO_TABS) {
				for (const item of cells(state, tab)) {
					if (item.unavailableReason !== undefined) continue;
					expect(item.request).not.toBeNull();
					expect(ShotSpecSchema.safeParse(item.request?.spec).error).toBe(
						undefined,
					);
					expect(StudioSlotsSchema.safeParse(item.request?.slots).error).toBe(
						undefined,
					);
					checked++;
				}
			}
		}
		expect(checked).toBeGreaterThan(100);
	});
});

describe("review fixes", () => {
	const openHero = () =>
		opened({
			layout: { kind: "hero-banner" },
			canvas: { preset: "readme-hero" },
		});
	const remove = (id: string): StudioAction => ({ type: "remove-screen", id });
	const canvas = (preset: "og-card" | "custom"): StudioAction => ({
		type: "choose-canvas",
		preset,
	});
	const terminal = () =>
		run(initialStudioState, {
			type: "add-screens",
			screens: [textScreen("t")],
		});

	it("fix 1: keeps an opened hero spec when the first screen arrives", () => {
		const state = run(openHero(), add("a"));
		expect(state.spec.layout.kind).toBe("hero-banner");
		expect(state.spec.canvas.preset).toBe("readme-hero");
	});

	it("fix 1: keeps a headline default the user then picked", () => {
		const state = run(
			headline(),
			{ type: "choose-layout", kind: "hero-banner" },
			add("a"),
		);
		expect(state.spec.layout.kind).toBe("hero-banner");
		expect(state.spec.canvas.preset).toBe("readme-preview");
		expect(state.remembered).not.toHaveProperty("headlineDefaults");
	});

	it("fix 1: reverts only what headline only changed", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-layout", kind: "hero-banner" },
			remove("a"),
			{ type: "start-headline" },
			add("b"),
		);
		expect(state.spec.layout.kind).toBe("hero-banner");
		expect(state.spec.canvas.preset).toBe("readme-preview");
	});

	it("fix 2: starts Custom from the named size, not an ignored override", () => {
		const state = run(
			opened({ canvas: { preset: "og-card", width: 1000 } }, image("a")),
			canvas("custom"),
		);
		expect(state.spec.canvas).toMatchObject({ width: 1200, height: 630 });
	});

	it("fix 2: leaves an ignored width and height out of the request", () => {
		const state = opened(
			{ canvas: { preset: "og-card", width: 1000, height: 500 } },
			image("a"),
		);
		expect(toRenderRequest(state)?.spec.canvas).toStrictEqual({
			preset: "og-card",
			padding: 64,
			pixelRatio: 1,
		});
		expect(state.spec.canvas.width).toBe(1000);
	});

	it("fix 2: removes an ignored width when 1x or 2x changes", () => {
		const state = opened(
			{ canvas: { preset: "og-card", width: 3000 } },
			image("a"),
		);
		const padded = run(state, {
			type: "edit",
			section: "canvas",
			values: { padding: 32 },
		});
		expect(padded.spec.canvas.width).toBe(3000);
		const doubled = run(state, {
			type: "edit",
			section: "canvas",
			values: { pixelRatio: 2 },
		});
		expect(doubled.spec.canvas).toStrictEqual({
			preset: "og-card",
			padding: 64,
			pixelRatio: 2,
		});
		expect(ShotSpecSchema.safeParse(doubled.spec).success).toBe(true);
	});

	it("fix 3: lowers Custom to 1x when the size does not fit at 2x", () => {
		const state = run(
			withScreens("a"),
			canvas("custom"),
			{
				type: "edit",
				section: "canvas",
				values: { width: 4096, height: 1000 },
			},
			canvas("og-card"),
			{ type: "edit", section: "canvas", values: { pixelRatio: 2 } },
			canvas("custom"),
		);
		expect(state.spec.canvas).toEqual({
			preset: "custom",
			width: 4096,
			height: 1000,
			padding: 64,
			pixelRatio: 1,
		});
		expect(ShotSpecSchema.safeParse(state.spec).success).toBe(true);
	});

	it("fix 3: keeps 2x when the Custom size fits", () => {
		const state = run(
			withScreens("a"),
			{ type: "edit", section: "canvas", values: { pixelRatio: 2 } },
			canvas("custom"),
		);
		expect(state.spec.canvas.pixelRatio).toBe(2);
	});

	const cascade = () =>
		run(withScreens("a", "b"), { type: "choose-layout", kind: "cascade" });

	it("fix 4: brings the multi-screen layout back after one screen", () => {
		const one = run(cascade(), remove("b"));
		expect(one.spec.layout.kind).toBe("single");
		expect(run(one, add("c")).spec.layout.kind).toBe("cascade");
	});

	it("fix 4: brings the layout back after no screens", () => {
		const state = run(cascade(), remove("b"), remove("a"), add("c", "d"));
		expect(state.spec.layout.kind).toBe("cascade");
	});

	it("fix 4: forgets the layout when a spec is opened", () => {
		const state = run(
			cascade(),
			remove("b"),
			{
				type: "open-spec",
				spec: ShotSpecSchema.parse({}),
				screens: [image("a")],
			},
			add("c"),
		);
		expect(state.spec.layout.kind).toBe("side-by-side");
	});

	const NOT_TERMINAL = "Terminal text always uses a terminal frame";

	it("fix 5: offers only terminal frames for terminal text", () => {
		const state = terminal();
		const frames = stripCells("frame", state);
		expect(
			frames
				.filter((item) => item.unavailableReason === undefined)
				.map((item) => item.id),
		).toEqual(["terminal-ghostty", "terminal-macos"]);
		for (const item of frames) {
			if (item.unavailableReason === undefined) continue;
			expect(item.unavailableReason).toBe(NOT_TERMINAL);
			expect(item.request).toBeNull();
		}
		expect(frames.filter((item) => item.chosen).map((item) => item.id)).toEqual(
			["terminal-ghostty"],
		);
		expect(run(state, { type: "choose-frame", style: "glass" })).toBe(state);
		expect(run(state, { type: "choose-frame", style: "browser-chrome" })).toBe(
			state,
		);
		expect(frameUnavailableReason(state, "glass")).toBe(NOT_TERMINAL);
		expect(frameUnavailableReason(state, "terminal-macos")).toBeUndefined();
		expect(state.spec.frame.style).toBe("macos-dark");
		const macos = run(state, {
			type: "choose-frame",
			style: "terminal-macos",
		});
		expect(
			stripCells("frame", macos)
				.filter((item) => item.chosen)
				.map((item) => item.id),
		).toEqual(["terminal-macos"]);
	});

	it("fix 5: has every frame again once there is an image", () => {
		const state = run(terminal(), add("a"));
		const frames = stripCells("frame", state);
		expect(frames.map((item) => item.unavailableReason)).toEqual(
			Array(12).fill(undefined),
		);
		expect(frames.filter((item) => item.chosen).map((item) => item.id)).toEqual(
			["macos-dark"],
		);
		expect(frameUnavailableReason(headline(), "glass")).toBeUndefined();
	});

	const titledHeadline = () =>
		run(headline(), {
			type: "edit",
			section: "typography",
			values: { title: "Hi" },
		});

	it("fix 7: makes bottom unavailable for a hero without screens", () => {
		const state = titledHeadline();
		const bottom = stripCells("headline", state)[2];
		expect(bottom).toMatchObject({
			id: "bottom",
			unavailableReason: "Looks the same as top without a screenshot",
			request: null,
		});
		expect(run(state, { type: "choose-position", position: "bottom" })).toBe(
			state,
		);
	});

	it("fix 7: marks top for an opened bottom hero without screens", () => {
		const state = opened({
			layout: { kind: "hero-banner" },
			typography: { title: "Hi", position: "bottom" },
		});
		expect(
			stripCells("headline", state)
				.filter((item) => item.chosen)
				.map((item) => item.id),
		).toEqual(["top"]);
	});

	it("fix 7: keeps all three with layout single or with screens", () => {
		for (const state of [
			run(titledHeadline(), { type: "choose-layout", kind: "single" }),
			run(titledHeadline(), add("a"), {
				type: "choose-layout",
				kind: "hero-banner",
			}),
		]) {
			expect(
				stripCells("headline", state).map((item) => item.unavailableReason),
			).toEqual([undefined, undefined, undefined]);
		}
	});

	it("fix 8: ignores choosing the current theme", () => {
		const state = opened({ frame: { style: "macos-light" } }, image("a"));
		expect(run(state, { type: "set-theme", theme: "dark" })).toBe(state);
	});

	it("keeps user-chosen values when headline only starts", () => {
		const hero = run(withScreens("a"), canvas("og-card"), remove("a"), {
			type: "start-headline",
		});
		expect(hero.spec.canvas.preset).toBe("og-card");
		expect(run(hero, add("b")).spec.canvas.preset).toBe("og-card");
	});

	it("keeps readme-hero picked again by the user", () => {
		const state = run(
			headline(),
			{ type: "choose-canvas", preset: "readme-preview" },
			{ type: "choose-canvas", preset: "readme-hero" },
			add("a"),
		);
		expect(state.spec.canvas.preset).toBe("readme-hero");
	});

	it("sends a headline that has only a badge or only a subtitle", () => {
		for (const values of [{ badge: "New" }, { subtitle: "Fast" }]) {
			const state = run(headline(), {
				type: "edit",
				section: "typography",
				values,
			});
			expect(toRenderRequest(state)?.spec.typography).toEqual({
				...values,
				position: "top",
			});
			expect(stripCells("headline", state)).toHaveLength(3);
		}
	});

	it("does not bring cleared colours back", () => {
		const state = run(
			withScreens("a"),
			{ type: "choose-background", preset: "dot-grid" },
			{
				type: "edit",
				section: "background",
				values: { paletteStops: ["#111111", "#222222"] },
			},
			{ type: "choose-background", preset: "auto-mesh" },
			{ type: "choose-background", preset: "dot-grid" },
			{
				type: "edit",
				section: "background",
				values: { paletteStops: undefined },
			},
			{ type: "choose-background", preset: "auto-mesh" },
			{ type: "choose-background", preset: "dot-grid" },
		);
		expect(state.spec.background).not.toHaveProperty("paletteStops");
	});
});

const repoRoot = path.resolve(import.meta.dirname, "..");
const STATE_FILES = [
	"src/studio/client/state/studio-state.ts",
	"src/studio/client/state/render-request.ts",
	"src/studio/client/state/strip-cells.ts",
];

function bareImportsFrom(...entries: string[]): string[] {
	const queue = entries.map((entry) => path.join(repoRoot, entry));
	const seen = new Set<string>();
	const bare = new Set<string>();
	for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
		if (seen.has(file)) continue;
		seen.add(file);
		const source = readFileSync(file, "utf8");
		for (const { fileName } of ts.preProcessFile(source, true, true)
			.importedFiles) {
			if (!fileName.startsWith(".")) {
				bare.add(fileName);
				continue;
			}
			const target = path
				.resolve(path.dirname(file), fileName)
				.replace(/\.js$/, ".ts");
			expect(existsSync(target), `${file} imports ${fileName}`).toBe(true);
			queue.push(target);
		}
	}
	return [...bare].sort();
}

describe("page state is browser-safe", () => {
	it("reaches no bare import other than zod", () => {
		expect(bareImportsFrom(...STATE_FILES)).toEqual(["zod"]);
	});

	it("type-checks without Node types", () => {
		const program = ts.createProgram(
			STATE_FILES.map((entry) => path.join(repoRoot, entry)),
			{
				target: ts.ScriptTarget.ES2023,
				module: ts.ModuleKind.NodeNext,
				moduleResolution: ts.ModuleResolutionKind.NodeNext,
				lib: ["lib.es2023.d.ts", "lib.dom.d.ts"],
				types: [],
				strict: true,
				noUncheckedIndexedAccess: true,
				skipLibCheck: true,
				noEmit: true,
			},
		);
		expect(
			ts
				.getPreEmitDiagnostics(program)
				.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ")),
		).toEqual([]);
	}, 30_000);
});
