![shotgraft](docs/assets/hero-banner.png)

# shotgraft

**Deterministic local mockup rendering engine, TypeScript/ESM library, CLI, stdio MCP server, and Agent Skill built around `ShotSpec` v1.0.**

Turn raw UI screenshots and ANSI terminal output into studio-grade, cross-OS identical mockups, GitHub README hero banners, Bento grids, and matched dark/light `<picture>` assets—completely offline with zero browser or network dependencies.

## Highlights

- **Deterministic & Cross-OS Identical:** Bundles SIL OFL fonts (Inter and Source Code Pro with `loadSystemFonts: false`), deterministic seeded OKLCH `k-means++` multi-stop gradient extraction, tiled film-grain overlays, and canonical `.shotspec.json` sidecars for byte-identical replay.
- **13 Clean-Room Frames & 3D Perspective Warps:** Desktop, browser, editor, terminal (`terminal-ghostty`, `terminal-macos` with ANSI SGR color parsing), diff (`split-diff`), phone, and tablet SVG bezels, plus 2x-supersampled Lanczos-3 inverse projective homography (`tilt-left`, `tilt-right`, `isometric-float`, or custom convex quad).
- **GitHub README Dark/Light Assets:** Generate matched `-dark.png` and `-light.png` pairs with `<picture>` `prefers-color-scheme` Markdown in a single command.
- **AI-Agent Native:** Ships a stdio MCP server (`5` tools), a 1-command installer for `8` AI coding clients, and a bundled Agent Skill (`skills/shotgraft/SKILL.md`).

## Architecture

![shotgraft Architecture](docs/assets/architecture.png)

`shotgraft` separates entry surfaces (`CLI`, `MCP`, `ESM API`, `install`) from canonical Zod v4 contracts, workspace path containment, pure-TS OKLCH/Lanczos-3 math, browser-portable SVG templates, and the headless `@resvg/resvg-js` + `sharp` compositor.

## Requirements & Installation

- Node.js `>= 22.13.0`

Install as a library or CLI:

```bash
npm install shotgraft
# or
pnpm add shotgraft
```

Or run directly without installing:

```bash
npx shotgraft --help
```

## CLI Quick Start & Command Reference

### Examples

```bash
# Frame a single screenshot and write a canonical .shotspec.json sidecar
npx shotgraft render ./raw/app.png --out ./docs/assets/app.png --frame macos-dark --bg auto-mesh --sidecar

# Replay a saved .shotspec.json sidecar deterministically
npx shotgraft render ./docs/assets/app.shotspec.json

# Generate matched dark/light PNGs and GitHub <picture> Markdown
npx shotgraft render ./raw/app.png --out ./docs/assets/app.png --dark-light --sidecar

# Compose 2–4 screenshots into a Bento grid, cascade, or side-by-side layout
npx shotgraft render ./raw/a.png ./raw/b.png ./raw/c.png --layout bento-grid --out ./docs/assets/bento.png

# Generate a wide GitHub README hero banner
npx shotgraft hero --title "shotgraft" --subtitle "Deterministic mockups for developers and AI agents" --badge "v0.1.0" --out ./docs/assets/hero.png --sidecar
```

### Commands

| Command                          | Description                                                | Key Options                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `render <inputOrSpec...>`        | Frame 1–4 screenshots or replay a `.shotspec.json` sidecar | `--out <path>`, `--frame <style>`, `--bg <preset>`, `--canvas <preset>`, `--perspective <preset>`, `--layout <kind>`, `--theme dark\|light`, `--padding <px>`, `--title <text>`, `--url <text>`, `--dark-light`, `--sidecar`, `--json` |
| `hero --title <text>`            | Generate a wide README hero, OG, or social banner          | `--subtitle <text>`, `--badge <text>`, `--icon <path>`, `--out <path>`, `--bg <preset>`, `--canvas <preset>`, `--theme dark\|light`, `--sidecar`, `--json`                                                                             |
| `presets`                        | List built-in ShotSpec presets                             | `-c, --category <all\|canvas\|frame\|background\|perspective\|shadow>`, `--json`                                                                                                                                                       |
| `mcp`                            | Start the stdio MCP server (`stdin`/`stdout` JSON-RPC)     | `--workspace <dir>`                                                                                                                                                                                                                    |
| `install --client <client\|all>` | Register `shotgraft` in local AI client configs            | `--server-name <name>`, `--command <cmd>`, `--dry-run`, `--json`                                                                                                                                                                       |

### Machine-Readable Output & Exit Codes

Pass `--json` to any CLI command (other than `mcp`) for structured envelopes on `stdout`:

```json
{ "ok": true, "data": { ... } }
```

```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

| Exit Code | Error Codes                                                                   | Meaning                                                            |
| --------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `0`       | —                                                                             | Success                                                            |
| `1`       | `FILE_NOT_FOUND`, `RENDER_ERROR`, `INSTALL_ERROR`                             | Missing file, render failure, or client config install error       |
| `2`       | `VALIDATION_ERROR`, `UNSUPPORTED_FORMAT`                                      | Invalid CLI usage, invalid `ShotSpec`, or unsupported input format |
| `3`       | `PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`, `PIXEL_LIMIT_EXCEEDED` | Security or resource-limit guard triggered                         |

## Programmatic Library Usage (TypeScript / ESM)

```ts
import fs from "node:fs/promises";
import {
	composeMockup,
	renderDarkLightPair,
	renderHeroBanner,
	renderMockup,
} from "shotgraft";

const input = await fs.readFile("./raw/app.png");

// 1. Frame a single screenshot in memory
const single = await renderMockup(input, {
	theme: "dark",
	frame: { style: "macos-dark", title: "Dashboard" },
	background: { preset: "auto-mesh" },
	perspective: { preset: "tilt-left" },
});
await fs.writeFile("./docs/assets/app.png", single.pngBuffer);

// 2. Render matched dark/light PNGs + GitHub <picture> Markdown
const pair = await renderDarkLightPair(
	input,
	{
		darkSrc: "docs/assets/preview-dark.png",
		lightSrc: "docs/assets/preview-light.png",
		alt: "Application preview",
	},
	{ background: { preset: "auto-mesh" } },
);

// 3. Render a README hero banner
const hero = await renderHeroBanner({
	theme: "dark",
	canvas: { preset: "readme-hero" },
	background: { preset: "cosmic-aurora" },
	typography: {
		badge: "v0.1.0",
		title: "shotgraft",
		subtitle: "Deterministic local mockups for developers and AI agents",
	},
});

// 4. Compose multiple screenshots into a Bento grid
const bento = await composeMockup(
	[{ imageBuffer: input }, { ansiText: "\x1b[32m✓ All checks passed\x1b[0m" }],
	{ layout: { kind: "bento-grid", columns: 2 } },
);
```

Additional exports from `shotgraft` include `buildSceneSvg`, `extractOklchPalette`, `warpHomography`, `canonicalizeShotSpecJson`, `generatePictureMarkdown`, `listPresets`, `ShotSpecSchema`, and `ShotgraftError`.

## MCP Server & 8-Client Setup

Register `shotgraft` in any of the 8 supported AI coding clients (`claude-code`, `claude-desktop`, `cursor`, `vscode`, `gemini-cli`, `codex`, `windsurf`, `cline`, or `all`):

```bash
npx shotgraft install --client cursor
npx shotgraft install --client all --dry-run
```

`shotgraft install` creates a `.bak` backup before mutating existing files, preserves unrelated JSON keys and Codex TOML tables/comments, blocks prototype-pollution and TOML injection, and is idempotent on repeat runs.

To start the stdio MCP server directly:

```bash
npx -y shotgraft mcp --workspace .
```

### MCP Tools (`5` Tools)

| Tool                 | Description                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frame_screenshot`   | Wrap a local screenshot (`inputPath`) or raw ANSI terminal text (`ansiText`) in a device frame with background, grain, and shadow, writing a PNG and `.shotspec.json` sidecar. |
| `create_hero_banner` | Generate a wide GitHub README hero, OG, or social banner PNG with title, subtitle, optional badge, icon, and `.shotspec.json` sidecar.                                         |
| `compose_layout`     | Combine 2–4 local screenshots into a `side-by-side`, `cascade`, or `bento-grid` mockup.                                                                                        |
| `beautify_readme`    | Batch-frame screenshots in a workspace folder into matched `-dark.png` and `-light.png` pairs, `.shotspec.json` sidecars, and GitHub `<picture>` Markdown.                     |
| `list_presets`       | Read-only catalog of built-in `canvas`, `frame`, `background`, `perspective`, and `shadow` presets.                                                                            |

The bundled Agent Skill lives at `skills/shotgraft/SKILL.md`.

## Built-in Presets

- **Canvas (`6`):** `readme-hero` (`1600×500`), `readme-preview` (`1600×900`), `og-card` (`1200×630`), `bento-2x2` (`1600×1000`), `social-x` (`1600×900`), `custom`.
- **Frames (`13`):** `none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `terminal-ghostty`, `terminal-macos`, `vscode`, `split-diff`, `phone-pro`, `android-pixel`, `tablet`.
- **Backgrounds (`7`):** `auto-mesh`, `obsidian-matte`, `archival-paper`, `dot-grid`, `cosmic-aurora`, `transparent`, `custom-gradient`.
- **Perspective (`4`):** `none`, `tilt-left`, `tilt-right`, `isometric-float`.
- **Shadow (`4`):** `none`, `soft`, `studio`, `dramatic`.

## Security & Determinism Guarantees

- **Zero Outbound Network I/O:** Any `http://` or `https://` input/icon reference or external SVG resource is rejected with `EXTERNAL_RESOURCE_BLOCKED` (exit `3`). `frame.url` is XML-escaped display text only.
- **Workspace Path Containment:** Parent traversal (`..`), symlinks resolving outside `--workspace` / `cwd`, Windows reserved device names (`CON`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`), trailing dots/spaces, and NTFS alternate data streams are rejected with `PATH_CONTAINMENT_ERROR` (exit `3`) before any file read or write.
- **Resource & SVG Bounds:** Input files are capped at `25 MB`, raster inputs at `64 MP` (`8192×8192`), and rendered output dimensions at `4096×4096` (`PIXEL_LIMIT_EXCEEDED`, exit `3`). SVG icons are sanitized against `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject>`, event handlers, and external `href`/`url()`. `<feTurbulence>` `numOctaves` is bounded to `1..9`, and disk writes use sibling temp files with atomic rename.
- **Stdio Transport Hygiene:** `stdout` in `shotgraft mcp` is strictly reserved for JSON-RPC frames; structured pre-redacted diagnostics write exclusively to `stderr` (`SHOTGRAFT_LOG_LEVEL`).

## Development

```bash
pnpm install
pnpm run check   # biome check ., tsc --noEmit, tsup build, vitest run
```

## License

MIT — bundled Inter and Source Code Pro fonts are licensed under SIL Open Font License 1.1 (`assets/fonts/OFL-1.1.txt`).
