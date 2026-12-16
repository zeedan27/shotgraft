import { z } from "zod";

export const CANVAS_PRESETS = [
	"readme-hero",
	"readme-preview",
	"og-card",
	"bento-2x2",
	"social-x",
	"custom",
] as const;

export const LAYOUT_KINDS = [
	"single",
	"hero-banner",
	"side-by-side",
	"cascade",
	"bento-grid",
] as const;

export const FRAME_STYLES = [
	"none",
	"macos-dark",
	"macos-light",
	"glass",
	"browser-arc",
	"browser-chrome",
	"terminal-ghostty",
	"terminal-macos",
	"vscode",
	"split-diff",
	"phone-pro",
	"android-pixel",
	"tablet",
] as const;

export const BACKGROUND_PRESETS = [
	"auto-mesh",
	"obsidian-matte",
	"archival-paper",
	"dot-grid",
	"cosmic-aurora",
	"transparent",
	"custom-gradient",
] as const;

export const SHADOW_PRESETS = ["none", "soft", "studio", "dramatic"] as const;

export const PERSPECTIVE_PRESETS = [
	"none",
	"tilt-left",
	"tilt-right",
	"isometric-float",
] as const;

export type CanvasPreset = (typeof CANVAS_PRESETS)[number];
export type LayoutKind = (typeof LAYOUT_KINDS)[number];
export type FrameStyle = (typeof FRAME_STYLES)[number];
export type BackgroundPreset = (typeof BACKGROUND_PRESETS)[number];
export type ShadowPreset = (typeof SHADOW_PRESETS)[number];
export type PerspectivePreset = (typeof PERSPECTIVE_PRESETS)[number];

export const CANVAS_DIMENSIONS: Record<
	Exclude<CanvasPreset, "custom">,
	{ width: number; height: number }
> = {
	"readme-hero": { width: 1600, height: 500 },
	"readme-preview": { width: 1600, height: 900 },
	"og-card": { width: 1200, height: 630 },
	"bento-2x2": { width: 1600, height: 1000 },
	"social-x": { width: 1600, height: 900 },
};

export type QuadPoint = [number, number];
export type PerspectiveQuad = [QuadPoint, QuadPoint, QuadPoint, QuadPoint];

export const MAX_OUTPUT_DIMENSION = 4096;

/**
 * Verifies that 4 normalized [0..1] points form a strictly convex quadrilateral
 * without self-intersections or collinear/degenerate edges.
 */
export function isValidConvexQuad(quad: readonly QuadPoint[]): boolean {
	if (quad.length !== 4) return false;
	for (const pt of quad) {
		const [x, y] = pt;
		if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
		if (x < 0 || x > 1 || y < 0 || y > 1) return false;
	}

	let expectedSign = 0;
	for (let i = 0; i < 4; i++) {
		const p0 = quad[i];
		const p1 = quad[(i + 1) % 4];
		const p2 = quad[(i + 2) % 4];
		if (!p0 || !p1 || !p2) return false;

		const dx1 = p1[0] - p0[0];
		const dy1 = p1[1] - p0[1];
		const dx2 = p2[0] - p1[0];
		const dy2 = p2[1] - p1[1];
		const cross = dx1 * dy2 - dy1 * dx2;

		if (Math.abs(cross) <= 1e-6) return false;
		const sign = cross > 0 ? 1 : -1;
		if (expectedSign === 0) {
			expectedSign = sign;
		} else if (sign !== expectedSign) {
			return false;
		}
	}
	return true;
}

const QuadPointSchema = z.tuple([
	z.number().min(0).max(1),
	z.number().min(0).max(1),
]);

const PerspectiveQuadSchema = z
	.tuple([QuadPointSchema, QuadPointSchema, QuadPointSchema, QuadPointSchema])
	.refine((quad) => isValidConvexQuad(quad), {
		message:
			"perspective.quad must be a strictly convex quadrilateral with non-zero area",
	});

const CanvasSchema = z
	.object({
		preset: z.enum(CANVAS_PRESETS).default("readme-preview"),
		width: z.number().int().min(320).max(4096).optional(),
		height: z.number().int().min(200).max(4096).optional(),
		padding: z.number().int().min(0).max(320).default(64),
		pixelRatio: z.union([z.literal(1), z.literal(2)]).default(1),
	})
	.superRefine((canvas, ctx) => {
		if (canvas.preset === "custom") {
			if (canvas.width === undefined || canvas.height === undefined) {
				ctx.addIssue({
					code: "custom",
					message:
						'canvas.width and canvas.height are required when canvas.preset is "custom"',
				});
				return;
			}
			if (
				canvas.width * canvas.pixelRatio > MAX_OUTPUT_DIMENSION ||
				canvas.height * canvas.pixelRatio > MAX_OUTPUT_DIMENSION
			) {
				ctx.addIssue({
					code: "custom",
					message: `canvas width * pixelRatio and height * pixelRatio must not exceed ${MAX_OUTPUT_DIMENSION}px`,
				});
			}
			return;
		}

		const dims = CANVAS_DIMENSIONS[canvas.preset];
		const w = canvas.width ?? dims.width;
		const h = canvas.height ?? dims.height;
		if (
			w * canvas.pixelRatio > MAX_OUTPUT_DIMENSION ||
			h * canvas.pixelRatio > MAX_OUTPUT_DIMENSION
		) {
			ctx.addIssue({
				code: "custom",
				message: `canvas width * pixelRatio and height * pixelRatio must not exceed ${MAX_OUTPUT_DIMENSION}px`,
			});
		}
	});

const LayoutSchema = z.object({
	kind: z.enum(LAYOUT_KINDS).default("single"),
	gap: z.number().int().min(8).max(160).default(32),
	columns: z.union([z.literal(2), z.literal(3)]).default(2),
});

const FrameSchema = z.object({
	style: z.enum(FRAME_STYLES).default("macos-dark"),
	cornerRadius: z.number().int().min(0).max(64).default(16),
	borderRing: z.boolean().default(true),
	title: z.string().max(120).optional(),
	url: z.string().max(200).optional(),
	splitLabels: z
		.object({
			left: z.string().min(1).max(40),
			right: z.string().min(1).max(40),
		})
		.optional(),
});

const BackgroundSchema = z.object({
	preset: z.enum(BACKGROUND_PRESETS).default("auto-mesh"),
	paletteStops: z
		.array(z.string().regex(/^#[0-9a-fA-F]{6}$/))
		.min(2)
		.max(4)
		.optional(),
	angleDeg: z.number().min(0).max(360).default(135),
	patternOpacity: z.number().min(0).max(1).default(0.14),
});

const GrainSchema = z.object({
	enabled: z.boolean().default(true),
	opacity: z.number().min(0).max(0.5).default(0.06),
	baseFrequency: z.number().min(0.1).max(2.5).default(0.75),
	numOctaves: z.number().int().min(1).max(9).default(3),
	seed: z.number().int().min(0).max(9999).default(42),
});

const ShadowSchema = z.object({
	preset: z.enum(SHADOW_PRESETS).default("studio"),
	intensity: z.number().min(0).max(2).default(1),
});

const PerspectiveSchema = z.object({
	preset: z.enum(PERSPECTIVE_PRESETS).default("none"),
	quad: PerspectiveQuadSchema.optional(),
});

const TypographySchema = z.object({
	badge: z.string().min(1).max(60).optional(),
	title: z.string().min(1).max(140).optional(),
	subtitle: z.string().min(1).max(280).optional(),
	position: z.enum(["top", "left", "bottom"]).default("top"),
	iconPath: z.string().min(1).max(260).optional(),
});

const SidecarInputItemSchema = z
	.object({
		kind: z.enum(["image", "ansi-text"]),
		path: z.string().min(1).max(512).optional(),
		text: z.string().max(32768).optional(),
		caption: z.string().max(120).optional(),
	})
	.superRefine((item, ctx) => {
		if (item.kind === "image" && !item.path) {
			ctx.addIssue({
				code: "custom",
				message: 'inputs[].path is required when kind is "image"',
			});
		}
		if (item.kind === "ansi-text" && item.text === undefined) {
			ctx.addIssue({
				code: "custom",
				message: 'inputs[].text is required when kind is "ansi-text"',
			});
		}
	});

export const ShotSpecSchema = z.object({
	schemaVersion: z.literal("1.0").default("1.0"),
	name: z.string().min(1).max(80).optional(),
	theme: z.enum(["dark", "light"]).default("dark"),
	canvas: CanvasSchema.prefault({}),
	layout: LayoutSchema.prefault({}),
	frame: FrameSchema.prefault({}),
	background: BackgroundSchema.prefault({}),
	grain: GrainSchema.prefault({}),
	shadow: ShadowSchema.prefault({}),
	perspective: PerspectiveSchema.prefault({}),
	typography: TypographySchema.optional(),
	inputs: z.array(SidecarInputItemSchema).min(1).max(4).optional(),
});

export type ShotSpec = z.infer<typeof ShotSpecSchema>;
export type ShotSpecInput = z.input<typeof ShotSpecSchema>;

export interface ShotSpecIssueLike {
	code?: string;
	path?: readonly PropertyKey[];
	message?: string;
	maximum?: unknown;
}

export function getShotSpecErrorCode(
	issues: readonly ShotSpecIssueLike[],
): "PIXEL_LIMIT_EXCEEDED" | "VALIDATION_ERROR" {
	for (const issue of issues) {
		if (issue.path?.[0] !== "canvas") continue;
		if (
			issue.message?.includes(`must not exceed ${MAX_OUTPUT_DIMENSION}px`) ||
			(issue.code === "too_big" &&
				issue.maximum === MAX_OUTPUT_DIMENSION &&
				(issue.path?.[1] === "width" || issue.path?.[1] === "height"))
		) {
			return "PIXEL_LIMIT_EXCEEDED";
		}
	}
	return "VALIDATION_ERROR";
}

export const PRESET_CATEGORIES = [
	"all",
	"canvas",
	"frame",
	"background",
	"perspective",
	"shadow",
] as const;

export type PresetCategory = (typeof PRESET_CATEGORIES)[number];

export interface CanvasPresetInfo {
	name: CanvasPreset;
	width: number | null;
	height: number | null;
}

export interface PresetCatalog {
	canvas?: CanvasPresetInfo[];
	frame?: readonly FrameStyle[];
	background?: readonly BackgroundPreset[];
	perspective?: readonly PerspectivePreset[];
	shadow?: readonly ShadowPreset[];
}

export function listPresets(category: PresetCategory = "all"): PresetCatalog {
	const canvasList: CanvasPresetInfo[] = CANVAS_PRESETS.map((preset) => {
		if (preset === "custom") {
			return { name: preset, width: null, height: null };
		}
		const dims = CANVAS_DIMENSIONS[preset];
		return { name: preset, width: dims.width, height: dims.height };
	});

	if (category === "canvas") return { canvas: canvasList };
	if (category === "frame") return { frame: [...FRAME_STYLES] };
	if (category === "background") return { background: [...BACKGROUND_PRESETS] };
	if (category === "perspective")
		return { perspective: [...PERSPECTIVE_PRESETS] };
	if (category === "shadow") return { shadow: [...SHADOW_PRESETS] };

	return {
		canvas: canvasList,
		frame: [...FRAME_STYLES],
		background: [...BACKGROUND_PRESETS],
		perspective: [...PERSPECTIVE_PRESETS],
		shadow: [...SHADOW_PRESETS],
	};
}
