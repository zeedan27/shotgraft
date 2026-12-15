export {
	buildBackgroundSvg,
	buildGrainSvg,
	buildShadowDef,
	clampGrainOctaves,
} from "./backgrounds.js";
export type { BundledFontAsset, BundledFonts } from "./fonts.js";
export { getBundledFonts } from "./fonts.js";
export type { TypographyBox } from "./scene-builder.js";
export {
	buildSceneSvg,
	computeTypographyBox,
	renderBezel,
} from "./scene-builder.js";
export type {
	BackgroundRenderOutput,
	BezelContentBox,
	BezelRenderInput,
	BezelRenderOutput,
	ResolvedSceneInput,
	SceneSlot,
	ShadowRenderOutput,
} from "./types.js";
export type { TypographyOverlayInput } from "./typography-overlay.js";
export { renderTypographyOverlay } from "./typography-overlay.js";
