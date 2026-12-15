import { z } from "zod";
import {
	BACKGROUND_PRESETS,
	CANVAS_PRESETS,
	FRAME_STYLES,
	PERSPECTIVE_PRESETS,
	PRESET_CATEGORIES,
} from "./shot-spec.js";

export const FrameScreenshotInputSchema = z
	.object({
		inputPath: z
			.string()
			.min(1)
			.optional()
			.describe(
				"Workspace-relative path to a local PNG, JPEG, or WebP screenshot.",
			),
		ansiText: z
			.string()
			.max(32768)
			.optional()
			.describe(
				"Raw CLI or terminal text to render inside a terminal frame when no image file is provided.",
			),
		outputPath: z
			.string()
			.min(1)
			.describe("Workspace-relative output PNG file path."),
		frame: z
			.enum(FRAME_STYLES)
			.optional()
			.describe("Device or window frame preset."),
		background: z
			.enum(BACKGROUND_PRESETS)
			.optional()
			.describe("Background gradient or texture preset."),
		canvas: z
			.enum(CANVAS_PRESETS)
			.optional()
			.describe("Target canvas aspect ratio preset."),
		perspective: z
			.enum(PERSPECTIVE_PRESETS)
			.optional()
			.describe("Optional 3D perspective tilt preset."),
		theme: z
			.enum(["dark", "light"])
			.optional()
			.describe("Frame and surface color theme."),
		title: z
			.string()
			.max(120)
			.optional()
			.describe("Window, tab, or terminal header title."),
		url: z
			.string()
			.max(200)
			.optional()
			.describe("Display-only URL text shown inside browser frames."),
		padding: z
			.number()
			.int()
			.min(0)
			.max(320)
			.optional()
			.describe("Outer canvas padding in pixels from 0 to 320."),
		writeSidecar: z
			.boolean()
			.optional()
			.describe("Write a matching .shotspec.json file beside the output PNG."),
	})
	.refine(
		(data) => data.inputPath !== undefined || data.ansiText !== undefined,
		{
			message: "Either inputPath or ansiText must be provided",
		},
	);

export const CreateHeroBannerInputSchema = z.object({
	title: z
		.string()
		.min(1)
		.max(140)
		.describe("Primary headline text displayed on the hero banner."),
	subtitle: z
		.string()
		.min(1)
		.max(280)
		.optional()
		.describe("Optional supporting tagline below the hero headline."),
	badge: z
		.string()
		.min(1)
		.max(60)
		.optional()
		.describe("Optional short pill badge above the hero headline."),
	outputPath: z
		.string()
		.min(1)
		.describe("Workspace-relative output PNG file path."),
	background: z
		.enum(BACKGROUND_PRESETS)
		.optional()
		.describe("Background gradient or texture preset."),
	theme: z
		.enum(["dark", "light"])
		.optional()
		.describe("Hero surface and typography color theme."),
	canvas: z
		.enum(["readme-hero", "og-card", "social-x"])
		.optional()
		.describe("Target banner canvas dimensions preset."),
	iconPath: z
		.string()
		.min(1)
		.max(260)
		.optional()
		.describe("Workspace-relative local SVG or PNG icon path."),
	writeSidecar: z
		.boolean()
		.optional()
		.describe("Write a matching .shotspec.json file beside the output PNG."),
});

export const ComposeLayoutInputSchema = z.object({
	inputPaths: z
		.array(z.string().min(1))
		.min(2)
		.max(4)
		.describe("Two to four workspace-relative local image paths to compose."),
	outputPath: z
		.string()
		.min(1)
		.describe("Workspace-relative output PNG file path."),
	layout: z
		.enum(["side-by-side", "cascade", "bento-grid"])
		.optional()
		.describe("Multi-screenshot arrangement preset."),
	frame: z
		.enum(FRAME_STYLES)
		.optional()
		.describe("Device or window frame preset."),
	background: z
		.enum(BACKGROUND_PRESETS)
		.optional()
		.describe("Background gradient or texture preset."),
	theme: z
		.enum(["dark", "light"])
		.optional()
		.describe("Frame and surface color theme."),
	title: z
		.string()
		.max(120)
		.optional()
		.describe("Optional header title above the composed layout."),
	writeSidecar: z
		.boolean()
		.optional()
		.describe("Write a matching .shotspec.json file beside the output PNG."),
});

export const BeautifyReadmeInputSchema = z.object({
	inputDir: z
		.string()
		.min(1)
		.describe(
			"Workspace-relative directory containing raw PNG/JPEG/WebP screenshots.",
		),
	outputDir: z
		.string()
		.min(1)
		.describe(
			"Workspace-relative directory for framed dark/light PNGs and sidecars.",
		),
	frame: z
		.enum(FRAME_STYLES)
		.optional()
		.describe("Device or window frame preset."),
	background: z
		.enum(BACKGROUND_PRESETS)
		.optional()
		.describe("Background gradient or texture preset."),
	heroTitle: z
		.string()
		.min(1)
		.max(140)
		.optional()
		.describe("Optional title to generate a matching README hero banner."),
	heroSubtitle: z
		.string()
		.min(1)
		.max(280)
		.optional()
		.describe("Optional subtitle for the generated README hero banner."),
});

export const ListPresetsInputSchema = z.object({
	category: z
		.enum(PRESET_CATEGORIES)
		.optional()
		.describe("Preset category filter to return."),
});

export interface McpToolAnnotations {
	readOnlyHint: boolean;
	destructiveHint: boolean;
	idempotentHint: boolean;
	openWorldHint: boolean;
}

export interface McpToolDefinition<TSchema extends z.ZodObject<z.ZodRawShape>> {
	name: string;
	description: string;
	inputSchema: TSchema;
	annotations: McpToolAnnotations;
}

export const MCP_TOOL_DEFINITIONS = [
	{
		name: "frame_screenshot",
		description:
			"Wrap a local screenshot file or raw ANSI terminal text in a device frame with background gradient, grain, and shadow, writing a PNG and ShotSpec sidecar.",
		inputSchema: FrameScreenshotInputSchema,
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
	},
	{
		name: "create_hero_banner",
		description:
			"Generate a wide GitHub README hero banner PNG with title, subtitle, optional badge, mesh gradient, and ShotSpec sidecar.",
		inputSchema: CreateHeroBannerInputSchema,
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
	},
	{
		name: "compose_layout",
		description:
			"Combine two to four local screenshots into a side-by-side comparison, overlapping cascade, or Bento grid mockup.",
		inputSchema: ComposeLayoutInputSchema,
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
	},
	{
		name: "beautify_readme",
		description:
			"Batch-frame screenshots in a workspace folder into matched dark and light README assets with ShotSpec sidecars and GitHub picture Markdown.",
		inputSchema: BeautifyReadmeInputSchema,
		annotations: {
			readOnlyHint: false,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
	},
	{
		name: "list_presets",
		description:
			"List built-in ShotSpec canvas sizes, device frames, background themes, shadows, and 3D perspective presets.",
		inputSchema: ListPresetsInputSchema,
		annotations: {
			readOnlyHint: true,
			destructiveHint: false,
			idempotentHint: true,
			openWorldHint: false,
		},
	},
] as const;

export type FrameScreenshotInput = z.infer<typeof FrameScreenshotInputSchema>;
export type CreateHeroBannerInput = z.infer<typeof CreateHeroBannerInputSchema>;
export type ComposeLayoutInput = z.infer<typeof ComposeLayoutInputSchema>;
export type BeautifyReadmeInput = z.infer<typeof BeautifyReadmeInputSchema>;
export type ListPresetsInput = z.infer<typeof ListPresetsInputSchema>;
