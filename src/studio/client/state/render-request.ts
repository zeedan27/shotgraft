import type { ShotSpecInput } from "../../../contracts/shot-spec.js";
import type { StudioSlots } from "../../contract.js";
import type { DraftSpec, StudioState } from "./studio-state.js";

export interface RenderRequest {
	spec: Omit<ShotSpecInput, "inputs">;
	slots: StudioSlots;
	images: Blob[];
}

function cleanTypography(
	typography: DraftSpec["typography"],
): DraftSpec["typography"] {
	if (!typography) return undefined;
	const { badge, title, subtitle, position } = typography;
	if (!badge && !title && !subtitle) return undefined;
	return {
		...(badge && { badge }),
		...(title && { title }),
		...(subtitle && { subtitle }),
		position,
	};
}

function cleanSpec(draft: DraftSpec): RenderRequest["spec"] {
	const { typography, frame, canvas, ...rest } = draft;
	const { width, height, ...namedCanvas } = canvas;
	const { splitLabels, ...plainFrame } = frame;
	const headline = cleanTypography(typography);
	return {
		...rest,
		// The engine ignores a width or height beside a named size.
		canvas: canvas.preset === "custom" ? canvas : namedCanvas,
		frame: {
			...plainFrame,
			...(splitLabels && {
				splitLabels: {
					left: splitLabels.left || "Before",
					right: splitLabels.right || "After",
				},
			}),
		},
		...(headline && { typography: headline }),
	};
}

export function toRenderRequest(state: StudioState): RenderRequest | null {
	const { screens, headlineOnly } = state;
	if (screens.length === 0 && !headlineOnly) return null;
	const slots: StudioSlots = [];
	const images: Blob[] = [];
	for (const screen of screens) {
		const caption =
			screens.length >= 2 && screen.caption
				? { caption: screen.caption }
				: undefined;
		if (screen.kind === "image") {
			slots.push({ kind: "image", ...caption });
			images.push(screen.file);
		} else {
			slots.push({ kind: "ansi-text", text: screen.text, ...caption });
		}
	}
	return { spec: cleanSpec(state.spec), slots, images };
}
