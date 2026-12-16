export type {
	CliJsonEnvelope,
	LogLevel,
	ShotgraftErrorCode,
} from "./contracts/envelopes.js";
export {
	ERROR_EXIT_CODES,
	errorEnvelope,
	logStderr,
	okEnvelope,
	redactSensitiveText,
	ShotgraftError,
} from "./contracts/envelopes.js";
export type {
	BeautifyReadmeInput,
	ComposeLayoutInput,
	CreateHeroBannerInput,
	FrameScreenshotInput,
	ListPresetsInput,
	McpToolAnnotations,
	McpToolDefinition,
} from "./contracts/mcp-tools.js";
export {
	BeautifyReadmeInputSchema,
	ComposeLayoutInputSchema,
	CreateHeroBannerInputSchema,
	FrameScreenshotInputSchema,
	ListPresetsInputSchema,
	MCP_TOOL_DEFINITIONS,
} from "./contracts/mcp-tools.js";
export type {
	BackgroundPreset,
	CanvasPreset,
	CanvasPresetInfo,
	FrameStyle,
	LayoutKind,
	PerspectivePreset,
	PerspectiveQuad,
	PresetCatalog,
	PresetCategory,
	QuadPoint,
	ShadowPreset,
	ShotSpec,
	ShotSpecInput,
} from "./contracts/shot-spec.js";
export {
	BACKGROUND_PRESETS,
	CANVAS_DIMENSIONS,
	CANVAS_PRESETS,
	FRAME_STYLES,
	isValidConvexQuad,
	LAYOUT_KINDS,
	listPresets,
	MAX_OUTPUT_DIMENSION,
	PERSPECTIVE_PRESETS,
	PRESET_CATEGORIES,
	SHADOW_PRESETS,
	ShotSpecSchema,
} from "./contracts/shot-spec.js";
export type { AnsiSpan } from "./engine/ansi-parser.js";
export {
	MAX_ANSI_TEXT_LENGTH,
	parseAnsiToLines,
} from "./engine/ansi-parser.js";
export type {
	WarpHomographyOptions,
	WarpHomographyResult,
} from "./engine/homography.js";
export {
	PERSPECTIVE_QUADS,
	solveInverseHomographyMatrix,
	warpHomography,
} from "./engine/homography.js";
export type { OklchColor } from "./engine/oklch-palette.js";
export {
	extractOklchPalette,
	MAX_INPUT_PIXELS,
	oklchToHex,
	oklchToRgb,
	rgbToOklch,
} from "./engine/oklch-palette.js";
export type {
	ComposeSlotInput,
	RenderMockupInput,
	RenderMockupResult,
	RenderOptions,
} from "./renderer/pipeline.js";
export {
	composeMockup,
	renderHeroBanner,
	renderMockup,
} from "./renderer/pipeline.js";
export type {
	RasterizeOptions,
	RasterizeRgbaResult,
} from "./renderer/rasterizer.js";
export {
	rasterizeSvgToPng,
	rasterizeSvgToRgba,
} from "./renderer/rasterizer.js";
export type {
	DarkLightPairOptions,
	DarkLightPairResult,
} from "./renderer/readme-assets.js";
export {
	canonicalizeShotSpecJson,
	generatePictureMarkdown,
	renderDarkLightPair,
} from "./renderer/readme-assets.js";
export type {
	BundledFontAsset,
	BundledFonts,
	ResolvedSceneInput,
	SceneSlot,
	TypographyBox,
	TypographyOverlayInput,
} from "./templates/index.js";
export {
	buildSceneSvg,
	computeTypographyBox,
	getBundledFonts,
	renderTypographyOverlay,
} from "./templates/index.js";
