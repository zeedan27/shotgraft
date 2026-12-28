# SOP: CLI Commands, Envelopes & Exit Codes (`src/cli.ts`, `src/cli/`)

> **Boundary Contract:** All CLI commands validate flags deterministically, enforce `assertNoExternalResources()` and pre-resolve `outputPath`, derived sidecar / dark-light output paths, and input paths via `resolveContainedPath()` **before** reading inputs/icons/sidecars or rendering (including pre-validating `sidecar.typography?.iconPath` and all image `sidecar.inputs[].path` in sidecar replay mode before reading referenced files), write outputs via `writeFileAtomic()`, log diagnostics only to `stderr`, and emit `CliJsonEnvelope` on `stdout` when `--json` is passed.

---

## 1. Command Inventory

- `shotgraft render <inputOrSpec...> [--out <path>] [--frame <style>] [--bg <preset>] [--canvas <preset>] [--perspective <preset>] [--layout <kind>] [--theme dark|light] [--padding <px>] [--title <text>] [--url <text>] [--dark-light] [--sidecar] [--json]`
  - Supports single-image `renderMockup()`, `.shotspec.json` sidecar replay (`readShotSpecSidecar()`), `2..4`-input `composeMockup()`, and `--dark-light` (`renderDarkLightPair()`).
- `shotgraft hero --title <text> [--subtitle <text>] [--badge <text>] [--icon <path>] [--out <path>] [--bg <preset>] [--canvas <preset>] [--theme dark|light] [--sidecar] [--json]`
  - Renders `renderHeroBanner()` with optional sanitized SVG/PNG `--icon`.
- `shotgraft presets [--category <cat>] [--json]`
- `shotgraft mcp [--workspace <dir>]`
- `shotgraft studio [--port <n>] [--open]`
  - Runs until stopped. Rules are in `architecture/studio.md` §4.

---

## 2. Deterministic Exit Codes & Envelopes

- `0`: Success (`okEnvelope(data)` on `--json`).
- `1`: `FILE_NOT_FOUND`, `RENDER_ERROR`, `INSTALL_ERROR`, `STUDIO_ERROR`.
- `2`: `VALIDATION_ERROR`, `UNSUPPORTED_FORMAT` (including invalid Commander arguments/flags).
- `3`: `PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`, `PIXEL_LIMIT_EXCEEDED`.
