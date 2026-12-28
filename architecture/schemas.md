# shotgraft — Authoritative Schemas & Observable Contracts

> **Data-First Rule:** `zod` v4 schemas in `src/contracts/` are the single canonical artifact. All TypeScript types (`z.infer` / `z.input`) and MCP JSON Schemas (`z.toJSONSchema`) derive directly from these definitions. Hand-written duplicate contract types and `as unknown as` type assertions across module boundaries are prohibited.

---

## 1. Canonical Scene Schema: `ShotSpec` v1.0 (`src/contracts/shot-spec.ts`)

```ts
export type CanvasPreset =
	| "readme-hero" // 1600 x 500 (16:5)
	| "readme-preview" // 1600 x 900 (16:9)
	| "og-card" // 1200 x 630
	| "bento-2x2" // 1600 x 1000
	| "social-x" // 1600 x 900
	| "custom"; // explicit width x height

export type LayoutKind =
	"single" | "hero-banner" | "side-by-side" | "cascade" | "bento-grid";

export type FrameStyle =
	| "none"
	| "macos-dark"
	| "macos-light"
	| "glass"
	| "browser-arc"
	| "browser-chrome"
	| "terminal-ghostty"
	| "terminal-macos"
	| "vscode"
	| "split-diff"
	| "phone-pro"
	| "android-pixel"
	| "tablet";

export type BackgroundPreset =
	| "auto-mesh"
	| "obsidian-matte"
	| "archival-paper"
	| "dot-grid"
	| "cosmic-aurora"
	| "transparent"
	| "custom-gradient";

export type ShadowPreset = "none" | "soft" | "studio" | "dramatic";

export type PerspectivePreset =
	"none" | "tilt-left" | "tilt-right" | "isometric-float";

export interface ShotSpec {
	schemaVersion: "1.0";
	name?: string; // 1..80 chars
	theme: "dark" | "light"; // default: "dark"
	canvas: {
		preset: CanvasPreset; // default: "readme-preview"
		width?: number; // int 320..4096 (required when preset === "custom")
		height?: number; // int 200..4096 (required when preset === "custom")
		padding: number; // int 0..320 (default: 64)
		pixelRatio: 1 | 2; // default: 1; INVARIANT: width * pixelRatio <= 4096 && height * pixelRatio <= 4096
	};
	layout: {
		kind: LayoutKind; // default: "single"
		gap: number; // int 8..160 (default: 32)
		columns?: 2 | 3; // default: 2 (used by bento-grid)
	};
	frame: {
		style: FrameStyle; // default: "macos-dark"
		cornerRadius: number; // int 0..64 (default: 16)
		borderRing: boolean; // default: true (1px inner glass highlight)
		title?: string; // 0..120 chars (window/tab/terminal title)
		url?: string; // 0..200 chars (display-only text inside browser pill; never fetched)
		splitLabels?: {
			left: string; // 1..40 chars
			right: string; // 1..40 chars
		};
	};
	background: {
		preset: BackgroundPreset; // default: "auto-mesh"
		paletteStops?: string[]; // 2..4 items matching /^#[0-9a-fA-F]{6}$/
		angleDeg: number; // number 0..360 (default: 135)
		patternOpacity: number; // number 0..1 (default: 0.14)
	};
	grain: {
		enabled: boolean; // default: true
		opacity: number; // number 0..0.5 (default: 0.06)
		baseFrequency: number; // number 0.1..2.5 (default: 0.75)
		numOctaves: number; // int 1..9 (default: 3); HARD INVARIANT: <= 9 (resvg panic guard)
		seed: number; // int 0..9999 (default: 42)
	};
	shadow: {
		preset: ShadowPreset; // default: "studio"
		intensity: number; // number 0..2 (default: 1.0)
	};
	perspective: {
		preset: PerspectivePreset; // default: "none"
		quad?: [
			[number, number],
			[number, number],
			[number, number],
			[number, number],
		]; // 4 convex normalized [x, y] points in 0..1; determinant > 1e-6
	};
	typography?: {
		badge?: string; // 1..60 chars
		title?: string; // 1..140 chars
		subtitle?: string; // 1..280 chars
		position: "top" | "left" | "bottom"; // default: "top"
		iconPath?: string; // workspace-relative sanitized SVG/PNG path (never http/https)
	};
	inputs?: Array<{
		kind: "image" | "ansi-text";
		path?: string; // workspace-relative path (required when kind === "image")
		text?: string; // max 32,768 chars (required when kind === "ansi-text")
		caption?: string; // 0..120 chars
	}>; // 1..4 items when persisted in .shotspec.json sidecar
}
```

---

## 2. Core Programmatic Library Contracts (`src/index.ts`)

All CLI commands and MCP tools are thin wrappers over these exported functions:

```ts
export type ShotSpecInput = z.input<typeof ShotSpecSchema>;

export interface RenderMockupResult {
	pngBuffer: Buffer;
	svgString: string; // deterministic browser-portable SVG scene string
	resolvedSpec: ShotSpec; // fully defaulted & validated ShotSpec v1.0
	width: number; // final output width in px
	height: number; // final output height in px
	paletteStops: string[]; // resolved #RRGGBB stops (from OKLCH k-means++ or preset)
	durationMs: number; // elapsed render time in ms
}

export function renderMockup(
	input: Buffer | Uint8Array | { ansiText: string },
	shotSpec?: Partial<ShotSpecInput>,
): Promise<RenderMockupResult>;

export function composeMockup(
	inputs: Array<{
		imageBuffer?: Buffer | Uint8Array;
		ansiText?: string;
		caption?: string;
	}>,
	shotSpec?: Partial<ShotSpecInput>,
): Promise<RenderMockupResult>;

export function renderHeroBanner(
	shotSpec: Partial<ShotSpecInput>,
): Promise<RenderMockupResult>;

export function extractOklchPalette(
	imageBuffer: Buffer | Uint8Array,
	stopCount?: 2 | 3 | 4,
): Promise<string[]>;

export function warpHomography(
	rgbaBuffer: Buffer | Uint8Array,
	width: number,
	height: number,
	quad: [
		[number, number],
		[number, number],
		[number, number],
		[number, number],
	],
	options?: { supersample?: 1 | 2 },
): { data: Buffer; width: number; height: number };

export function buildSceneSvg(sceneInput: ResolvedSceneInput): string;

export function listPresets(
	category?:
		| "all"
		| "canvas"
		| "frame"
		| "background"
		| "perspective"
		| "shadow",
): PresetCatalog;
```

---

## 3. MCP Server Tool Contracts (`shotgraft mcp`)

### `apigraft grade` (`G01`–`G16`) `100 / 100 A+` Compliance Invariants

Every MCP tool registered by `shotgraft mcp` MUST satisfy all 16 deterministic grader rules:

1. **`G01` & `G02` (Compact Budget):** Exactly `5` tools; total serialized `tools/list` schema `< 3,000` estimated tokens.
2. **`G03`–`G05` & `G09` (Naming & Descriptions):** Lowercase `snake_case` names (`^[a-z][a-z0-9_]{1,63}$`); tool descriptions `30..250` chars.
3. **`G06`–`G08` & `G14` (Strict Parameter Schemas):**
   - Every parameter property has a non-empty `description` and an explicit JSON Schema `type` string (`"string"`, `"number"`, `"integer"`, `"boolean"`, `"array"`, `"object"`) — zero top-level `anyOf` unions.
   - Zero opaque `object` parameters lacking explicit `properties`.
   - Every finite choice uses JSON Schema `enum`; descriptions avoid prose-enum patterns (`"one of"`, `"allowed values"`, `"options:"`, `"e.g."`, or `a | b`).
4. **`G10`–`G13` & `G15`–`G16`:** Non-CRUD distinct tools (`jaccard < 0.85`); `list_presets` sets `annotations.readOnlyHint: true`; zero destructive-named tools; zero secrets in schemas or defaults.

### Tool Inventory (5 Tools)

1. **`frame_screenshot`** (`annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`)
   - **Description:** `"Wrap a local screenshot file or raw ANSI terminal text in a device frame with background gradient, grain, and shadow, writing a PNG and ShotSpec sidecar."`
   - **Inputs (`type: "object"`):**
     - `inputPath` (`type: "string"`, optional): Workspace-relative path to a local PNG, JPEG, or WebP screenshot.
     - `ansiText` (`type: "string"`, optional): Raw CLI or terminal text to render inside a terminal frame when no image file is provided.
     - `outputPath` (`type: "string"`, required): Workspace-relative output PNG file path.
     - `frame` (`type: "string"`, enum: all 13 `FrameStyle` values, optional): Device or window frame preset.
     - `background` (`type: "string"`, enum: all 7 `BackgroundPreset` values, optional): Background gradient or texture preset.
     - `canvas` (`type: "string"`, enum: all 6 `CanvasPreset` values, optional): Target canvas aspect ratio preset.
     - `perspective` (`type: "string"`, enum: all 4 `PerspectivePreset` values, optional): Optional 3D perspective tilt preset.
     - `theme` (`type: "string"`, enum: `["dark", "light"]`, optional): Frame and surface color theme.
     - `title` (`type: "string"`, optional): Window, tab, or terminal header title.
     - `url` (`type: "string"`, optional): Display-only URL text shown inside browser frames.
     - `padding` (`type: "integer"`, optional): Outer canvas padding in pixels from 0 to 320.
     - `writeSidecar` (`type: "boolean"`, optional): Write a matching .shotspec.json file beside the output PNG.
2. **`create_hero_banner`** (`annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`)
   - **Description:** `"Generate a wide GitHub README hero banner PNG with title, subtitle, optional badge, mesh gradient, and ShotSpec sidecar."`
   - **Inputs (`type: "object"`):** `title` (`string`, required), `subtitle` (`string`, optional), `badge` (`string`, optional), `outputPath` (`string`, required), `background` (`string`, enum, optional), `theme` (`string`, enum: `["dark", "light"]`, optional), `canvas` (`string`, enum: `["readme-hero", "og-card", "social-x"]`, optional), `iconPath` (`string`, optional), `writeSidecar` (`boolean`, optional).
3. **`compose_layout`** (`annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`)
   - **Description:** `"Combine two to four local screenshots into a side-by-side comparison, overlapping cascade, or Bento grid mockup."`
   - **Inputs (`type: "object"`):** `inputPaths` (`type: "array"`, `items: { type: "string" }`, required, `2..4` items), `outputPath` (`type: "string"`, required), `layout` (`type: "string"`, enum: `["side-by-side", "cascade", "bento-grid"]`, optional), `frame` (`type: "string"`, enum: all 13 `FrameStyle` values, optional), `background` (`type: "string"`, enum: all 7 `BackgroundPreset` values, optional), `theme` (`type: "string"`, enum: `["dark", "light"]`, optional), `title` (`string`, optional), `writeSidecar` (`type: "boolean"`, optional).
4. **`beautify_readme`** (`annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }`)
   - **Description:** `"Batch-frame screenshots in a workspace folder into matched dark and light README assets with ShotSpec sidecars and GitHub picture Markdown."`
   - **Inputs (`type: "object"`):** `inputDir` (`type: "string"`, required), `outputDir` (`type: "string"`, required), `frame` (`type: "string"`, enum: all 13 `FrameStyle` values, optional), `background` (`type: "string"`, enum: all 7 `BackgroundPreset` values, optional), `heroTitle` (`string`, optional), `heroSubtitle` (`string`, optional).
5. **`list_presets`** (`annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }`)
   - **Description:** `"List built-in ShotSpec canvas sizes, device frames, background themes, shadows, and 3D perspective presets."`
   - **Inputs (`type: "object"`):** `category` (`type: "string"`, enum: `["all", "canvas", "frame", "background", "perspective", "shadow"]`, optional).

---

## 4. CLI Command, Envelope & Exit-Code Contracts (`shotgraft`)

### Commands

- `shotgraft render <inputOrSpec...> [--out <path>] [--frame <style>] [--bg <preset>] [--canvas <preset>] [--perspective <preset>] [--theme dark|light] [--padding <px>] [--dark-light] [--sidecar] [--json]`
- `shotgraft hero --title <text> [--subtitle <text>] [--badge <text>] [--icon <path>] [--out <path>] [--bg <preset>] [--theme dark|light] [--sidecar] [--json]`
- `shotgraft presets [--category <cat>] [--json]`
- `shotgraft mcp` — Starts stdio MCP server (`stdin`/`stdout` JSON-RPC; all diagnostics on `stderr`).
- `shotgraft install --client <client|all> [--server-name <name>] [--command <cmd>] [--dry-run] [--json]`
  - `SupportedClient`: `"claude-code" | "claude-desktop" | "cursor" | "vscode" | "gemini-cli" | "codex" | "windsurf" | "cline"`.

### Deterministic Error Codes & Exit Codes (`src/contracts/envelopes.ts`)

```ts
export type ShotgraftErrorCode =
	| "VALIDATION_ERROR" // exit 2
	| "UNSUPPORTED_FORMAT" // exit 2
	| "PATH_CONTAINMENT_ERROR" // exit 3
	| "EXTERNAL_RESOURCE_BLOCKED" // exit 3
	| "PIXEL_LIMIT_EXCEEDED" // exit 3
	| "FILE_NOT_FOUND" // exit 1
	| "RENDER_ERROR" // exit 1
	| "INSTALL_ERROR" // exit 1
	| "STUDIO_ERROR"; // exit 1
```

- `--json` CLI responses follow `{ ok: true, data: T } | { ok: false, error: { code: ShotgraftErrorCode, message: string, details?: Record<string, unknown> } }`.

---

## 5. Observable Contract Semantics, `WHEN → THEN` Requirements & Hard Invariants (T1+)

1. **Authoritative Owner:** `src/contracts/` owns all Zod schemas; `core`, `render`, `mcp`, `cli`, and `install` import `z.infer` types directly from `src/contracts/`.
2. **Stateless Core vs. Atomic Disk Writes:** `renderMockup`, `composeMockup`, and `renderHeroBanner` are pure in-memory transforms with zero filesystem side effects. CLI and MCP file writers write to a sibling temp file and atomically rename (`fs.renameSync`), leaving any prior PNG or `.shotspec.json` intact on failure.
3. **Untrusted Stored Data:** Existing `.shotspec.json` sidecars are parsed through `ShotSpecSchema.safeParse` on read as untrusted input; invalid `schemaVersion`, unknown enums, or out-of-range fields fail loudly with `VALIDATION_ERROR` (exit code `2`).
4. **Triggered Requirements (`WHEN → THEN`):**
   - `WHEN` `grain.numOctaves > 9` is passed to `ShotSpecSchema` `→ THEN` reject with `VALIDATION_ERROR`; and at SVG generation, clamp `Math.min(9, Math.max(1, Math.trunc(numOctaves)))`.
   - `WHEN` `inputPath`, `outputPath`, `iconPath`, `inputDir`, or `outputDir` resolves outside `workspaceRoot` (via `..`, symlink, Windows reserved name `CON`/`PRN`/`AUX`/`NUL`/`COM1-9`/`LPT1-9`, trailing dot/space, or `:`) `→ THEN` abort before any disk read/write with `PATH_CONTAINMENT_ERROR` (exit code `3`).
   - `WHEN` any input path, SVG `iconPath`, or `svgString` source contains `http://`, `https://`, `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject`, or `on*` event attributes `→ THEN` abort immediately with `EXTERNAL_RESOURCE_BLOCKED` (exit code `3`) without network I/O.
   - `WHEN` input file size exceeds `25 MB`, image pixels exceed `67,108,864` (`64 MP`), or `width * pixelRatio > 4096` / `height * pixelRatio > 4096` `→ THEN` abort with `PIXEL_LIMIT_EXCEEDED` (exit code `3`).
   - `WHEN` `background.preset === "auto-mesh"` and `paletteStops` is omitted `→ THEN` `extractOklchPalette` extracts `3` deterministic `#RRGGBB` stops via seeded `k-means++` in OKLCH space (falling back cleanly to dark/light default stops for solid-color inputs).
   - `WHEN` `perspective.preset !== "none"` `→ THEN` apply 2x-supersampled Lanczos-3 inverse projective homography (`warpHomography`) before final compositing; if a custom `quad` is non-convex or has determinant `<= 1e-6`, fail with `VALIDATION_ERROR`.
   - `WHEN` `beautify_readme` or `shotgraft render --dark-light` runs `→ THEN` emit matched `<name>-dark.png` + `<name>-light.png` + `<name>.shotspec.json` sidecars plus GitHub `<picture>` Markdown (`prefers-color-scheme: dark` and `light`).
   - `WHEN` `shotgraft install` runs against any of the `8` MCP clients `→ THEN` create a `.bak` backup before mutating existing files, preserve unrelated JSON keys or TOML tables/comments, reject prototype/TOML injection, and return `changed: false` on repeat identical runs.
5. **Hard Invariants:**
   - **Invariant 1:** Zero outbound network connections ever occur anywhere in Cycle 1 code.
   - **Invariant 2:** `feTurbulence` `numOctaves` never exceeds `9` in any generated SVG.
   - **Invariant 3:** Zero `Math.random()` calls exist in palette extraction, grain generation, or scene SVG building.
   - **Invariant 4:** `@resvg/resvg-js` always runs with `loadSystemFonts: false` and bundled SIL OFL `.ttf` fonts.
   - **Invariant 5:** `stdout` in `shotgraft mcp` is strictly reserved for MCP JSON-RPC framing.

---

## 6. Local Studio Contract (Cycle 2 — Approved, In Progress)

- **Command:** `shotgraft studio [--port <n>] [--open]`. Port order: `--port`, `SHOTGRAFT_STUDIO_PORT`, then `4321`. Prints the URL; opens a browser only with `--open`. Stops cleanly on `Ctrl+C`.
- **New error code:** `STUDIO_ERROR` (exit `1`), for example when the port is in use. It never silently picks another port.
- **Owner:** the server owns rendering; the client imports `ShotSpecSchema` types and never redefines them.

| Route                   | Request                                                                                                                                   | Success                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `GET /` and `/assets/*` | none                                                                                                                                      | Built client files                                                                                |
| `GET /api/presets`      | none                                                                                                                                      | `{ ok: true, data: PresetCatalog }`                                                               |
| `POST /api/render`      | `multipart/form-data`: `spec` (ShotSpec JSON), `slots` (ordered list of `{ kind, caption?, text? }`), and one `image` file per image slot | `image/png` with `X-Shotgraft-Width`, `X-Shotgraft-Height`, and `X-Shotgraft-Duration-Ms` headers |

- **Slot routing:** `0` slots use `renderHeroBanner`, `1` uses `renderMockup`, `2..4` use `composeMockup`.
- **Errors:** the existing `{ ok: false, error }` envelope. `VALIDATION_ERROR` and `UNSUPPORTED_FORMAT` return `400`; `PIXEL_LIMIT_EXCEEDED` returns `413`; failed token, Host, or Origin checks return `403`; a full queue returns `429` with `Retry-After`; `RENDER_ERROR` returns `500`.
- **Retries:** rendering has no side effects, so any request is safe to repeat.
- **Dark and light pair:** the client sends two requests; `macos-dark` and `macos-light` frames switch with the theme, matching `renderDarkLightPair`.
- **Invariants:** no outbound connections, no disk writes, and no path parameters. Cycle 1 invariants still apply.

**Server details (approved 2026-12-28):**

- **Token:** 32 random bytes per run, placed in a `<meta>` tag of the served page and sent as `X-Shotgraft-Token` on every `/api` request. It is never logged or put in a URL.
- **Origin:** required and exact on `POST`. On `GET`, checked when present, because browsers omit it for same-origin reads.
- **Queue:** a request is admitted or refused before its body is read, so refused uploads use no memory.
- **Oversized body:** answer `413` and discard the remaining bytes, up to a further `105 MB`, then close. Closing at once would hide the error from the browser.
- **Codes not covered above:** `403` and `429` use `STUDIO_ERROR`; an unknown route returns `404` with `FILE_NOT_FOUND`; a wrong method returns `405` with `VALIDATION_ERROR`.
- **Ignored fields:** `typography.iconPath` and `inputs` are removed from the spec before rendering.
- **Headers:** `Cache-Control: no-store` on the page and `/api`; CSP `default-src 'none'` with own-origin scripts, styles, fonts, and connections, `blob:` images, and no framing; `nosniff`; `no-referrer`.
