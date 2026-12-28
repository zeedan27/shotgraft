import { z } from "zod";

export const STUDIO_ROUTES = {
	page: "/",
	assetsPrefix: "/assets/",
	apiPrefix: "/api/",
	presets: "/api/presets",
	render: "/api/render",
} as const;

export const STUDIO_HEADERS = {
	token: "X-Shotgraft-Token",
	width: "X-Shotgraft-Width",
	height: "X-Shotgraft-Height",
	durationMs: "X-Shotgraft-Duration-Ms",
} as const;

export const STUDIO_FORM_FIELDS = {
	spec: "spec",
	slots: "slots",
	image: "image",
} as const;

export const STUDIO_TOKEN_META_NAME = "shotgraft-token";
export const STUDIO_TOKEN_PLACEHOLDER = "__SHOTGRAFT_TOKEN__";

// Engine limits are repeated, not imported: the engine files load Node modules,
// and the browser client imports this file.
export const STUDIO_LIMITS = {
	maxSlots: 4,
	maxTextLength: 32_768,
	maxCaptionLength: 120,
	maxImageBytes: 25 * 1024 * 1024,
	maxImagePixels: 67_108_864,
	maxBodyBytes: 105 * 1024 * 1024,
} as const;

const CaptionSchema = z.string().max(STUDIO_LIMITS.maxCaptionLength).optional();

export const StudioSlotSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("image"),
		caption: CaptionSchema,
	}),
	z.strictObject({
		kind: z.literal("ansi-text"),
		text: z.string().max(STUDIO_LIMITS.maxTextLength),
		caption: CaptionSchema,
	}),
]);

export const StudioSlotsSchema = z
	.array(StudioSlotSchema)
	.max(STUDIO_LIMITS.maxSlots);

export type StudioSlot = z.infer<typeof StudioSlotSchema>;
export type StudioSlots = z.infer<typeof StudioSlotsSchema>;
