# SOP: Stdio MCP Server (`src/mcp/`)

> **Stdio Transport Invariant:** `stdout` in `shotgraft mcp` is strictly reserved for MCP JSON-RPC frames. All diagnostics, startup notices, and error logs emit pre-redacted JSON to `stderr` via `logStderr`.

---

## 1. Tool Inventory (`G01`–`G16` Compliant)

Registered from `MCP_TOOL_DEFINITIONS` (`src/contracts/mcp-tools.ts`):

1. `frame_screenshot` — Wraps a local screenshot (`inputPath`) or raw ANSI text (`ansiText`) in a device frame, writing an atomic PNG and optional `.shotspec.json` sidecar.
2. `create_hero_banner` — Generates a wide README hero banner (`1600×500` default) with optional badge, subtitle, sanitized SVG/PNG `iconPath`, and sidecar.
3. `compose_layout` — Combines `2..4` local screenshots into `side-by-side`, `cascade`, or `bento-grid` layouts.
4. `beautify_readme` — Batch-frames all `.png`/`.jpg`/`.jpeg`/`.webp` screenshots in `inputDir` into matched `-dark.png` + `-light.png` + `.shotspec.json` assets in `outputDir` (plus optional `heroTitle` banners) and returns GitHub `<picture>` Markdown.
5. `list_presets` (`annotations.readOnlyHint: true`) — Returns built-in canvas, frame, background, perspective, and shadow presets.

---

## 2. Security & Atomic I/O Boundary (`src/mcp/handlers.ts`)

- **Pre-Resolution URL Guard:** Every path parameter (`inputPath`, `outputPath`, `iconPath`, `inputPaths`, `inputDir`, `outputDir`) is checked via `assertNoExternalResources()` _before_ `resolveContainedPath()` or `readContainedFile()`, ensuring external schemes (`http://`, `https://`, `ftp://`, `file://`) fail loudly with `EXTERNAL_RESOURCE_BLOCKED`.
- **Pre-Read Containment & Atomic Writes:** Every mutating MCP tool (`frame_screenshot`, `create_hero_banner`, `compose_layout`, `beautify_readme`) pre-resolves `outputPath`, derived `.shotspec.json` sidecar paths, dark/light/hero output paths, and all multi-input paths via `resolveContainedPath()` **before** any `readContainedFile()` call, render invocation, or `writeFileAtomic()` write. Unsafe output or sibling input paths abort with `PATH_CONTAINMENT_ERROR` before touching disk and prevent partial PNG writes if a derived sidecar path fails containment.
- **Workspace Containment:** All reads use `readContainedFile()` (with `25 MB` cap and symlink/Windows-reserved-name guards) and all writes use `resolveContainedPath()` + `writeFileAtomic()`. `toPosixRelative()` canonicalizes `workspaceRoot` via `fs.realpathSync` so symlinked workspaces (e.g. macOS `/tmp` → `/private/tmp`) emit clean workspace-relative paths.
- **Structured Error Envelopes:** `wrapMcpHandler` catches `ShotgraftError` and unexpected errors, logs redacted context to `stderr` via `logStderr()`, and returns `{ isError: true, content: [{ type: "text", text: JSON.stringify(errorEnvelope(err), null, 2) }] }` without crashing the server.
