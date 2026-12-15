import { renderDesktopBezel } from "./bezels-desktop.js";
import {
	renderTerminalMobileBezel,
	type TerminalMobileFrameStyle,
} from "./bezels-terminal-mobile.js";
import type { BezelRenderInput, BezelRenderOutput } from "./types.js";

export {
	buildBackgroundSvg,
	buildGrainSvg,
	buildShadowDef,
	clampGrainOctaves,
} from "./backgrounds.js";
export type {
	BackgroundRenderOutput,
	BezelContentBox,
	BezelRenderInput,
	BezelRenderOutput,
	ResolvedSceneInput,
	SceneSlot,
	ShadowRenderOutput,
} from "./types.js";

function isTerminalMobileStyle(
	style: BezelRenderInput["frame"]["style"],
): style is TerminalMobileFrameStyle {
	return (
		style === "terminal-ghostty" ||
		style === "terminal-macos" ||
		style === "phone-pro" ||
		style === "android-pixel" ||
		style === "tablet"
	);
}

export function renderBezel(input: BezelRenderInput): BezelRenderOutput {
	if (isTerminalMobileStyle(input.frame.style)) {
		return renderTerminalMobileBezel({
			...input,
			frame: { ...input.frame, style: input.frame.style },
		});
	}
	return renderDesktopBezel({
		...input,
		frame: { ...input.frame, style: input.frame.style },
	});
}
