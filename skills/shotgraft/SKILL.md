---

name: shotgraft
description: Deterministic local mockup rendering engine, CLI, and stdio MCP server for framing screenshots, ANSI terminal output, GitHub README hero banners, Bento grids, and dark/light <picture> assets.
---

# shotgraft

Use `shotgraft` to turn raw screenshots and CLI output into studio-grade, deterministic mockups, GitHub README hero banners, Bento grids, and dark/light `<picture>` assets—locally with zero browser or outbound network dependencies.

---

## 1. When to Use

- Framing UI screenshots in clean-room desktop, browser, terminal, or mobile bezels.
- Rendering ANSI terminal output into crisp terminal cards (`terminal-ghostty`, `terminal-macos`).
- Generating wide GitHub README hero banners (`readme-hero`, `1600×500`), Open Graph cards (`og-card`, `1200×630`), or social cards (`social-x`).
- Composing 2–4 screenshots into `side-by-side`, `cascade`, or `bento-grid` layouts.
- Batch-generating matched dark and light README assets with `.shotspec.json` sidecars and `<picture>` Markdown.

Tip: if the project already has Playwright or Puppeteer, capture the source screenshot at `deviceScaleFactor: 2` before calling `shotgraft`, so text stays sharp if the image is enlarged to fill its frame.
Do not add a browser dependency just for this.

---

## 2. Install & Connect

Register `shotgraft` in any of the 8 supported MCP clients (`claude-code`, `claude-desktop`, `cursor`, `vscode`, `gemini-cli`, `codex`, `windsurf`, `cline`, or `all`):

```bash
npx shotgraft install --client cursor
npx shotgraft install --client all --dry-run
```

Or run the stdio MCP server directly:

```bash
npx -y shotgraft mcp --workspace .
```

---

## 3. MCP Tools (5 Tools)

1. **`frame_screenshot`** — Wrap a local screenshot (`inputPath`) or raw ANSI terminal text (`ansiText`) in a device frame (`frame`, `background`, `canvas`, `perspective`, `theme`, `title`, `url`, `padding`, `writeSidecar`) and write a PNG + `.shotspec.json` sidecar to `outputPath`.
2. **`create_hero_banner`** — Generate a wide README hero banner (`title`, `subtitle`, `badge`, `iconPath`, `background`, `theme`, `canvas`, `writeSidecar`) to `outputPath`.
3. **`compose_layout`** — Combine 2–4 local screenshots (`inputPaths`) into `side-by-side`, `cascade`, or `bento-grid` (`frame`, `background`, `theme`, `title`, `writeSidecar`) at `outputPath`.
4. **`beautify_readme`** — Batch-frame screenshots in `inputDir` into matched `-dark.png` and `-light.png` pairs + `.shotspec.json` sidecars in `outputDir` (with optional `heroTitle` / `heroSubtitle`), returning GitHub `<picture>` Markdown.
5. **`list_presets`** _(read-only)_ — List built-in `canvas`, `frame`, `background`, `perspective`, and `shadow` presets (`category`).

---

## 4. CLI Commands

- `shotgraft render <inputOrSpec...> [--out <path>] [--frame <style>] [--bg <preset>] [--canvas <preset>] [--perspective <preset>] [--layout <kind>] [--theme dark|light] [--padding <px>] [--title <text>] [--url <text>] [--dark-light] [--sidecar] [--json]`
- `shotgraft hero --title <text> [--subtitle <text>] [--badge <text>] [--icon <path>] [--out <path>] [--bg <preset>] [--canvas <preset>] [--theme dark|light] [--sidecar] [--json]`
- `shotgraft presets [--category <cat>] [--json]`
- `shotgraft mcp [--workspace <dir>]`
- `shotgraft install --client <client|all> [--server-name <name>] [--command <cmd>] [--dry-run] [--json]`

Pass `--json` for structured `{ ok: true, data }` / `{ ok: false, error: { code, message } }` output on `stdout`.

### Exit Codes

- `0` — Success
- `1` — `FILE_NOT_FOUND`, `RENDER_ERROR`, `INSTALL_ERROR`
- `2` — `VALIDATION_ERROR`, `UNSUPPORTED_FORMAT`
- `3` — `PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`, `PIXEL_LIMIT_EXCEEDED`

---

## 5. Recommended Presets & GitHub `<picture>` Dark/Light Pattern

- **Frames (13):** `none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `terminal-ghostty`, `terminal-macos`, `vscode`, `split-diff`, `phone-pro`, `android-pixel`, `tablet`.
- **Backgrounds (7):** `auto-mesh` (OKLCH k-means++ from input), `obsidian-matte`, `archival-paper`, `dot-grid`, `cosmic-aurora`, `transparent`, `custom-gradient`.
- **Canvas (6):** `readme-hero` (`1600×500`), `readme-preview` (`1600×900`), `og-card` (`1200×630`), `bento-2x2` (`1600×1000`), `social-x` (`1600×900`), `custom`.
- **Perspective (4):** `none`, `tilt-left`, `tilt-right`, `isometric-float`.
- **Shadow (4):** `none`, `soft`, `studio`, `dramatic`.

Use `shotgraft render --dark-light` or `beautify_readme` to generate GitHub README dark/light assets:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/preview-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/preview-light.png">
  <img alt="Application preview" src="docs/assets/preview-light.png">
</picture>
```

---

## 6. Determinism & Security Guarantees

- **Zero Outbound Network I/O:** Any `http://` or `https://` input/icon reference or SVG external resource is rejected with `EXTERNAL_RESOURCE_BLOCKED` (exit `3`). `frame.url` is display-only text.
- **Strict Workspace Path Containment:** Parent traversal (`..`), symlinks escaping the workspace, and Windows reserved filenames are rejected with `PATH_CONTAINMENT_ERROR` (exit `3`).
- **Safe Grain & Resource Bounds:** `numOctaves <= 9` is enforced at schema and SVG boundaries; inputs are capped at `25 MB`, `64 MP`, and `4096×4096` output pixels.
- **Deterministic Outputs:** Bundled SIL OFL fonts (`loadSystemFonts: false`), seeded OKLCH clustering, and canonical `.shotspec.json` sidecars ensure byte-identical replay across runs and OSes.
