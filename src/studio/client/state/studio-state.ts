import {
	type BackgroundPreset,
	CANVAS_DIMENSIONS,
	type CanvasPreset,
	type FrameStyle,
	type LayoutKind,
	MAX_OUTPUT_DIMENSION,
	type PerspectivePreset,
	type ShadowPreset,
	type ShotSpec,
	ShotSpecSchema,
} from "../../../contracts/shot-spec.js";
import { STUDIO_LIMITS } from "../../contract.js";

export const STUDIO_TABS = [
	"layout",
	"canvas",
	"frame",
	"background",
	"tilt",
	"shadow",
	"headline",
] as const;

export type StudioTab = (typeof STUDIO_TABS)[number];

export type StudioScreen = { id: string; name: string; caption?: string } & (
	| { kind: "image"; file: Blob }
	| { kind: "ansi-text"; text: string }
);

export type DraftSpec = Omit<ShotSpec, "inputs">;

type Typography = NonNullable<DraftSpec["typography"]>;
export type HeadlinePosition = Typography["position"];
type BrowserStyle = "browser-arc" | "browser-chrome";
type ManyScreenLayout = Exclude<LayoutKind, "single" | "hero-banner">;

export interface StudioState {
	spec: DraftSpec;
	screens: readonly StudioScreen[];
	headlineOnly: boolean;
	tab: StudioTab;
	remembered: {
		browser: BrowserStyle;
		customSize?: { width: number | undefined; height: number | undefined };
		palettes: Partial<Record<BackgroundPreset, string[]>>;
		specTilt?: DraftSpec["perspective"];
		// Set only for what headline only changed and the user has not chosen since.
		headlineDefaults?: { layout?: true; canvas?: true };
		manyLayout?: ManyScreenLayout;
	};
}

type SectionEdit<Section extends string, Values> = {
	type: "edit";
	section: Section;
	values: Partial<Values>;
};

export type StudioEdit =
	| SectionEdit<
			"canvas",
			Pick<DraftSpec["canvas"], "width" | "height" | "padding" | "pixelRatio">
	  >
	| SectionEdit<"layout", Pick<DraftSpec["layout"], "gap" | "columns">>
	| SectionEdit<
			"frame",
			Pick<
				DraftSpec["frame"],
				"cornerRadius" | "borderRing" | "title" | "url" | "splitLabels"
			>
	  >
	| SectionEdit<
			"background",
			Pick<
				DraftSpec["background"],
				"paletteStops" | "angleDeg" | "patternOpacity"
			>
	  >
	| SectionEdit<"grain", DraftSpec["grain"]>
	| SectionEdit<"shadow", Pick<DraftSpec["shadow"], "intensity">>
	| SectionEdit<"typography", Pick<Typography, "badge" | "title" | "subtitle">>;

export type StudioAction =
	| { type: "add-screens"; screens: readonly StudioScreen[] }
	| { type: "replace-screen"; id: string; screen: StudioScreen }
	| { type: "remove-screen"; id: string }
	| { type: "move-screen"; id: string; to: number }
	| { type: "set-caption"; id: string; caption: string }
	| { type: "set-screen-text"; id: string; text: string }
	| { type: "start-headline" }
	| { type: "open-tab"; tab: StudioTab }
	| { type: "set-theme"; theme: DraftSpec["theme"] }
	| { type: "choose-layout"; kind: LayoutKind }
	| { type: "choose-canvas"; preset: CanvasPreset }
	| { type: "choose-frame"; style: FrameStyle }
	| { type: "choose-background"; preset: BackgroundPreset }
	| { type: "choose-tilt"; preset: PerspectivePreset | "from-spec" }
	| { type: "choose-shadow"; preset: ShadowPreset }
	| { type: "choose-position"; position: HeadlinePosition }
	| StudioEdit
	| {
			type: "open-spec";
			spec: ShotSpec;
			screens: readonly StudioScreen[];
	  };

const DEFAULT_BROWSER: BrowserStyle = "browser-arc";

export const initialStudioState: StudioState = {
	spec: ShotSpecSchema.parse({}),
	screens: [],
	headlineOnly: false,
	tab: "frame",
	remembered: { browser: DEFAULT_BROWSER, palettes: {} },
};

export function studioMode(
	state: StudioState,
): "empty" | "headline" | "screens" {
	if (state.screens.length > 0) return "screens";
	return state.headlineOnly ? "headline" : "empty";
}

export function tabDisabledReason(
	state: StudioState,
	tab: StudioTab,
): string | undefined {
	const mode = studioMode(state);
	if (mode === "empty") return "Add a screenshot first";
	if (
		mode === "headline" &&
		(tab === "frame" || tab === "tilt" || tab === "shadow")
	) {
		return "Needs a screenshot or terminal text";
	}
	return undefined;
}

function isOneScreenLayout(kind: LayoutKind): kind is "single" | "hero-banner" {
	return kind === "single" || kind === "hero-banner";
}

export function layoutUnavailableReason(
	state: StudioState,
	kind: LayoutKind,
): string | undefined {
	const oneScreenLayout = isOneScreenLayout(kind);
	if (state.screens.length >= 2) {
		return oneScreenLayout ? "Shows only one screen" : undefined;
	}
	return oneScreenLayout ? undefined : "Needs two or more screens";
}

export function isTerminalOnly(state: StudioState): boolean {
	return (
		state.screens.length > 0 &&
		state.screens.every((screen) => screen.kind === "ansi-text")
	);
}

export function frameUnavailableReason(
	state: StudioState,
	style: FrameStyle,
): string | undefined {
	if (!isTerminalOnly(state)) return undefined;
	return style === "terminal-ghostty" || style === "terminal-macos"
		? undefined
		: "Terminal text always uses a terminal frame";
}

// The engine draws a hero banner without screens the same at the top and bottom.
export function positionUnavailableReason(
	state: StudioState,
	position: HeadlinePosition,
): string | undefined {
	return position === "bottom" &&
		state.screens.length === 0 &&
		state.spec.layout.kind === "hero-banner"
		? "Looks the same as top without a screenshot"
		: undefined;
}

export function isBrowserStyle(style: FrameStyle): style is BrowserStyle {
	return style === "browser-arc" || style === "browser-chrome";
}

export function mockupName(state: StudioState): string {
	if (state.spec.name) return state.spec.name;
	const first = state.screens.find((screen) => screen.kind === "image");
	const stem = first?.name.replace(/\.[^.]*$/, "").trim() ?? "";
	let cut = stem.slice(0, 80);
	// A high surrogate at the end has lost its other half.
	const last = cut.charCodeAt(cut.length - 1);
	if (cut.length < stem.length && last >= 0xd800 && last <= 0xdbff) {
		cut = cut.slice(0, -1);
	}
	return cut || "shotgraft-mockup";
}

function sameValue(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (
		typeof a !== "object" ||
		typeof b !== "object" ||
		a === null ||
		b === null
	) {
		return false;
	}
	const left = Object.entries(a);
	const right = new Map(Object.entries(b));
	return (
		left.length === right.size &&
		left.every(
			([key, value]) => right.has(key) && sameValue(value, right.get(key)),
		)
	);
}

// An undefined value removes the field instead of leaving an empty key.
function merge<T extends object>(target: T, values: NoInfer<Partial<T>>): T {
	const next = { ...target, ...values };
	for (const key of Object.keys(values) as (keyof T)[]) {
		if (values[key] === undefined) delete next[key];
	}
	return next;
}

function withSpec(state: StudioState, patch: Partial<DraftSpec>): StudioState {
	const spec = { ...state.spec, ...patch };
	return sameValue(spec, state.spec) ? state : { ...state, spec };
}

function withScreen(
	state: StudioState,
	id: string,
	change: (screen: StudioScreen) => StudioScreen,
): StudioState {
	const index = state.screens.findIndex((screen) => screen.id === id);
	const current = state.screens[index];
	if (current === undefined) return state;
	const next = change(current);
	if (next === current) return state;
	return { ...state, screens: state.screens.with(index, next) };
}

function addScreens(
	state: StudioState,
	added: readonly StudioScreen[],
): StudioState {
	const before = state.screens.length;
	const taken = added.slice(0, STUDIO_LIMITS.maxSlots - before);
	if (taken.length === 0) return state;
	const screens = [...state.screens, ...taken];
	let { layout, canvas } = state.spec;
	const { headlineDefaults, ...remembered } = state.remembered;
	if (before === 0) {
		if (headlineDefaults?.layout) layout = { ...layout, kind: "single" };
		if (headlineDefaults?.canvas) {
			canvas = chooseCanvasSize(canvas, "readme-preview");
		}
	}
	if (before < 2 && screens.length >= 2 && isOneScreenLayout(layout.kind)) {
		layout = { ...layout, kind: remembered.manyLayout ?? "side-by-side" };
	}
	return {
		...state,
		remembered,
		spec: { ...state.spec, layout, canvas },
		screens,
		headlineOnly: false,
		tab: before === 0 ? "frame" : state.tab,
	};
}

function removeScreen(state: StudioState, id: string): StudioState {
	const screens = state.screens.filter((screen) => screen.id !== id);
	if (screens.length === state.screens.length) return state;
	if (screens.length !== 1) return { ...state, screens };
	const { kind } = state.spec.layout;
	return {
		...state,
		screens,
		spec: {
			...state.spec,
			layout: { ...state.spec.layout, kind: "single" },
		},
		remembered: isOneScreenLayout(kind)
			? state.remembered
			: { ...state.remembered, manyLayout: kind },
	};
}

function moveScreen(state: StudioState, id: string, to: number): StudioState {
	const from = state.screens.findIndex((screen) => screen.id === id);
	const moved = state.screens[from];
	if (moved === undefined) return state;
	const target = Math.min(Math.max(to, 0), state.screens.length - 1);
	if (target === from) return state;
	const screens = state.screens.toSpliced(from, 1).toSpliced(target, 0, moved);
	return { ...state, screens };
}

function startHeadline(state: StudioState): StudioState {
	if (studioMode(state) !== "empty") return state;
	let { layout, canvas } = state.spec;
	const headlineDefaults: StudioState["remembered"]["headlineDefaults"] = {};
	if (layout.kind === "single") {
		layout = { ...layout, kind: "hero-banner" };
		headlineDefaults.layout = true;
	}
	if (canvas.preset === "readme-preview") {
		canvas = chooseCanvasSize(canvas, "readme-hero");
		headlineDefaults.canvas = true;
	}
	return {
		...state,
		remembered: { ...state.remembered, headlineDefaults },
		spec: { ...state.spec, layout, canvas },
		headlineOnly: true,
		tab: "headline",
	};
}

// Width and height belong to Custom only, because the schema checks them elsewhere too.
function chooseCanvasSize(
	canvas: DraftSpec["canvas"],
	preset: CanvasPreset,
	size?: StudioState["remembered"]["customSize"],
): DraftSpec["canvas"] {
	const { width, height, ...rest } = canvas;
	return merge<DraftSpec["canvas"]>({ ...rest, preset }, { ...size });
}

function chooseCanvas(state: StudioState, preset: CanvasPreset): StudioState {
	const { canvas } = state.spec;
	if (canvas.preset === preset) return state;
	let { customSize } = state.remembered;
	let size: StudioState["remembered"]["customSize"];
	if (canvas.preset === "custom") {
		customSize = { width: canvas.width, height: canvas.height };
	} else if (preset === "custom") {
		const inUse = CANVAS_DIMENSIONS[canvas.preset];
		size = customSize ?? { ...inUse };
	}
	const next = chooseCanvasSize(canvas, preset, size);
	const largest = Math.max(size?.width ?? 0, size?.height ?? 0);
	if (largest * next.pixelRatio > MAX_OUTPUT_DIMENSION) next.pixelRatio = 1;
	return {
		...state,
		spec: { ...state.spec, canvas: next },
		remembered: { ...state.remembered, customSize },
	};
}

function chooseFrame(state: StudioState, style: FrameStyle): StudioState {
	if (frameUnavailableReason(state, style)) return state;
	const browser = isBrowserStyle(style) ? style : state.remembered.browser;
	if (
		style === state.spec.frame.style &&
		browser === state.remembered.browser
	) {
		return state;
	}
	return {
		...state,
		spec: { ...state.spec, frame: { ...state.spec.frame, style } },
		remembered: { ...state.remembered, browser },
	};
}

function chooseBackground(
	state: StudioState,
	preset: BackgroundPreset,
): StudioState {
	const { paletteStops, ...background } = state.spec.background;
	if (background.preset === preset) return state;
	const palettes = { ...state.remembered.palettes };
	if (paletteStops) palettes[background.preset] = paletteStops;
	else delete palettes[background.preset];
	const restored = palettes[preset];
	return {
		...state,
		spec: {
			...state.spec,
			background: {
				...background,
				preset,
				...(restored && { paletteStops: restored }),
			},
		},
		remembered: { ...state.remembered, palettes },
	};
}

function chooseTilt(
	state: StudioState,
	preset: PerspectivePreset | "from-spec",
): StudioState {
	const perspective =
		preset === "from-spec" ? state.remembered.specTilt : { preset };
	return perspective ? withSpec(state, { perspective }) : state;
}

function choosePosition(
	state: StudioState,
	position: HeadlinePosition,
): StudioState {
	if (
		positionUnavailableReason(state, position) ||
		(state.spec.typography?.position ?? "top") === position
	) {
		return state;
	}
	return withSpec(state, {
		typography: { ...state.spec.typography, position },
	});
}

function edit(state: StudioState, action: StudioEdit): StudioState {
	const { spec } = state;
	switch (action.section) {
		case "canvas": {
			let { canvas } = spec;
			const values = { ...action.values };
			if (canvas.preset !== "custom") {
				delete values.width;
				delete values.height;
				// The engine ignores these, but the schema checks them at 2x.
				if (values.pixelRatio !== undefined) {
					canvas = chooseCanvasSize(canvas, canvas.preset);
				}
			}
			return withSpec(state, { canvas: merge(canvas, values) });
		}
		case "layout":
			return withSpec(state, { layout: merge(spec.layout, action.values) });
		case "frame":
			return withSpec(state, { frame: merge(spec.frame, action.values) });
		case "background":
			return withSpec(state, {
				background: merge(spec.background, action.values),
			});
		case "grain":
			return withSpec(state, { grain: merge(spec.grain, action.values) });
		case "shadow":
			return withSpec(state, { shadow: merge(spec.shadow, action.values) });
		case "typography": {
			const typography = merge<Typography>(
				spec.typography ?? { position: "top" },
				action.values,
			);
			const untouched =
				spec.typography === undefined && Object.keys(typography).length === 1;
			return untouched ? state : withSpec(state, { typography });
		}
	}
}

function openSpec(
	state: StudioState,
	opened: ShotSpec,
	added: readonly StudioScreen[],
): StudioState {
	const { inputs: _inputs, ...spec } = opened;
	const screens = added.slice(0, STUDIO_LIMITS.maxSlots);
	const { canvas, frame, background, perspective } = spec;
	return {
		...state,
		spec,
		screens,
		headlineOnly: screens.length === 0,
		tab: screens.length === 0 ? "headline" : "frame",
		remembered: {
			browser: isBrowserStyle(frame.style) ? frame.style : DEFAULT_BROWSER,
			...(canvas.preset === "custom" && {
				customSize: { width: canvas.width, height: canvas.height },
			}),
			palettes: background.paletteStops
				? { [background.preset]: background.paletteStops }
				: {},
			...(perspective.quad && { specTilt: perspective }),
		},
	};
}

// A value the user picks is no longer headline only's to undo.
function keepHeadlineDefault(
	state: StudioState,
	field: "layout" | "canvas",
): StudioState {
	const { headlineDefaults } = state.remembered;
	if (!headlineDefaults?.[field]) return state;
	const { [field]: _kept, ...rest } = headlineDefaults;
	return {
		...state,
		remembered: { ...state.remembered, headlineDefaults: rest },
	};
}

export function studioReducer(
	state: StudioState,
	action: StudioAction,
): StudioState {
	switch (action.type) {
		case "add-screens":
			return addScreens(state, action.screens);
		case "replace-screen":
			return withScreen(state, action.id, () => action.screen);
		case "remove-screen":
			return removeScreen(state, action.id);
		case "move-screen":
			return moveScreen(state, action.id, action.to);
		case "set-caption":
			return withScreen(state, action.id, (screen) =>
				(screen.caption ?? "") === action.caption
					? screen
					: { ...screen, caption: action.caption },
			);
		case "set-screen-text":
			return withScreen(state, action.id, (screen) =>
				screen.kind !== "ansi-text" || screen.text === action.text
					? screen
					: { ...screen, text: action.text },
			);
		case "start-headline":
			return startHeadline(state);
		case "open-tab":
			return action.tab === state.tab || tabDisabledReason(state, action.tab)
				? state
				: { ...state, tab: action.tab };
		case "set-theme": {
			const { frame, theme } = state.spec;
			if (action.theme === theme) return state;
			const isMac =
				frame.style === "macos-dark" || frame.style === "macos-light";
			return withSpec(state, {
				theme: action.theme,
				...(isMac && {
					frame: { ...frame, style: `macos-${action.theme}` as const },
				}),
			});
		}
		case "choose-layout":
			return studioMode(state) === "empty" ||
				layoutUnavailableReason(state, action.kind)
				? state
				: withSpec(keepHeadlineDefault(state, "layout"), {
						layout: { ...state.spec.layout, kind: action.kind },
					});
		case "choose-canvas":
			return chooseCanvas(keepHeadlineDefault(state, "canvas"), action.preset);
		case "choose-frame":
			return chooseFrame(state, action.style);
		case "choose-background":
			return chooseBackground(state, action.preset);
		case "choose-tilt":
			return chooseTilt(state, action.preset);
		case "choose-shadow":
			return withSpec(state, {
				shadow: { ...state.spec.shadow, preset: action.preset },
			});
		case "choose-position":
			return choosePosition(state, action.position);
		case "edit":
			return edit(state, action);
		case "open-spec":
			return openSpec(state, action.spec, action.screens);
	}
}
