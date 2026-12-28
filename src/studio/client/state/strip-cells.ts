import {
	BACKGROUND_PRESETS,
	CANVAS_PRESETS,
	FRAME_STYLES,
	LAYOUT_KINDS,
	PERSPECTIVE_PRESETS,
	SHADOW_PRESETS,
} from "../../../contracts/shot-spec.js";
import { type RenderRequest, toRenderRequest } from "./render-request.js";
import {
	frameUnavailableReason,
	isBrowserStyle,
	isTerminalOnly,
	layoutUnavailableReason,
	positionUnavailableReason,
	type StudioAction,
	type StudioState,
	type StudioTab,
	studioReducer,
	tabDisabledReason,
} from "./studio-state.js";

export interface StripCell {
	id: string;
	label: string;
	chosen: boolean;
	unavailableReason?: string;
	crop: "full" | "top-left" | "bottom-right";
	select: StudioAction;
	request: RenderRequest | null;
}

type Option = Pick<StripCell, "id" | "chosen" | "select"> & {
	label?: string;
	unavailableReason?: string;
};

function options(tab: StudioTab, state: StudioState): Option[] {
	const { spec, remembered } = state;
	switch (tab) {
		case "layout":
			return LAYOUT_KINDS.map((kind) => {
				const unavailableReason = layoutUnavailableReason(state, kind);
				return {
					id: kind,
					chosen: spec.layout.kind === kind,
					select: { type: "choose-layout", kind },
					...(unavailableReason && { unavailableReason }),
				};
			});
		case "canvas":
			return CANVAS_PRESETS.map((preset) => ({
				id: preset,
				chosen: spec.canvas.preset === preset,
				select: { type: "choose-canvas", preset },
			}));
		case "frame": {
			// The engine draws terminal-ghostty for text under any other frame.
			const drawn =
				isTerminalOnly(state) && spec.frame.style !== "terminal-macos"
					? "terminal-ghostty"
					: spec.frame.style;
			// Both browser names draw the same picture, so they share one cell.
			return FRAME_STYLES.filter((style) => style !== "browser-chrome").map(
				(style) => {
					const unavailableReason = frameUnavailableReason(state, style);
					const option: Option =
						style === "browser-arc"
							? {
									id: "browser",
									label: "Browser",
									chosen: isBrowserStyle(drawn),
									select: { type: "choose-frame", style: remembered.browser },
								}
							: {
									id: style,
									chosen: drawn === style,
									select: { type: "choose-frame", style },
								};
					return {
						...option,
						...(unavailableReason && { unavailableReason }),
					};
				},
			);
		}
		case "background":
			return BACKGROUND_PRESETS.map((preset) => ({
				id: preset,
				chosen: spec.background.preset === preset,
				select: { type: "choose-background", preset },
			}));
		case "tilt": {
			const { quad, preset: current } = spec.perspective;
			const presets: Option[] = PERSPECTIVE_PRESETS.map((preset) => ({
				id: preset,
				chosen: !quad && current === preset,
				select: { type: "choose-tilt", preset },
			}));
			if (!remembered.specTilt) return presets;
			return [
				...presets,
				{
					id: "from-spec",
					label: "From spec",
					chosen: quad !== undefined,
					select: { type: "choose-tilt", preset: "from-spec" },
				},
			];
		}
		case "shadow":
			return SHADOW_PRESETS.map((preset) => ({
				id: preset,
				chosen: spec.shadow.preset === preset,
				select: { type: "choose-shadow", preset },
			}));
		case "headline": {
			const { typography } = spec;
			if (!typography?.badge && !typography?.title && !typography?.subtitle) {
				return [];
			}
			// Where bottom is unavailable, top stands for both.
			const drawn = positionUnavailableReason(state, typography.position)
				? "top"
				: typography.position;
			return (["top", "left", "bottom"] as const).map((position) => {
				const unavailableReason = positionUnavailableReason(state, position);
				return {
					id: position,
					chosen: drawn === position,
					select: { type: "choose-position", position },
					...(unavailableReason && { unavailableReason }),
				};
			});
		}
	}
}

function cellRequest(
	tab: StudioTab,
	state: StudioState,
	select: StudioAction,
): RenderRequest | null {
	const request = toRenderRequest(studioReducer(state, select));
	if (!request) return null;
	const { spec } = request;
	return {
		...request,
		spec: {
			...spec,
			canvas: { ...spec.canvas, pixelRatio: 1 },
			...((tab === "frame" || tab === "background" || tab === "shadow") && {
				perspective: { preset: "none" },
			}),
		},
	};
}

export function stripCells(tab: StudioTab, state: StudioState): StripCell[] {
	if (tabDisabledReason(state, tab)) return [];
	const crop =
		tab === "frame" ? "top-left" : tab === "shadow" ? "bottom-right" : "full";
	return options(tab, state).map((option) => ({
		...option,
		label: option.label ?? option.id,
		crop,
		request: option.unavailableReason
			? null
			: cellRequest(tab, state, option.select),
	}));
}
