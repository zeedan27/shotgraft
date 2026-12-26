# shotgraft — Task Plan (Cycle 1)

> **Protocol:** S.C.O.P.E. Phase-by-Phase Execution. Plan one active phase or subphase at a time; never write detailed multi-phase code plans upfront. Stop at every phase boundary and gate for explicit user approval.

---

## Phase 0: Initialization (Mandatory Setup)

- [x] Initialize git repository on `main` (`git init -b main`)
- [x] Create `.gitignore` excluding `.env*`, `node_modules/`, `dist/`, `.next/`, `coverage/`, `.tmp/`, `.taste-skill/`, `*.har`, `cookies.json`, and `.worktrees/`
- [x] Create `.env.example` with variable names only (zero secrets)
- [x] Create root `AGENTS.md` from `AGENTS.template.md` (`< 200` lines, no YAML frontmatter)
- [x] Initialize `task_plan.md`, `findings.md`, and `progress.md`
- [x] Initialize `architecture/schemas.md`, `architecture/decisions.md`, and `architecture/maintenance.md`
- [x] Verify local S.C.O.P.E. core & UI skills + MCP inventory
- [x] Confirm Hard Halt: zero files created in `src/`, `tools/`, or `tests/`, and no `package.json` before Gate 1

---

## Phase 1: Specification

### Subphase 1A: Functional, Stack & Data Specification

- [x] Run `/grill-me` discovery & resolve all `[NEEDS CLARIFICATION: ...]` markers in `findings.md`
- [x] Lock Tier (`T1 Production`), 12-Layer Decision Table, Measurable Thresholds, and T1+ threat sketch in `findings.md`
- [x] Lock `ShotSpec` v1.0, programmatic library exports, `G01`–`G16`-compliant MCP tool schemas, CLI contracts, and `WHEN → THEN` invariants in `architecture/schemas.md`
- [x] Promote `ADR-001`–`ADR-006` in `architecture/decisions.md` and pass Spec Quality Check ("Unit Tests for English")

### Subphase 1B: Design & UI Specification _(Skipped in Cycle 1)_

- [x] **Skipped (Headless Cycle 1):** `Layer 1 Frontend` is explicitly deferred to Cycle 2 (`Backlog B-001`); Cycle 1 produces headless library, CLI, stdio MCP server, and `skills/shotgraft/SKILL.md` with browser-portable `buildSceneSvg` output.

### Gate 1 Approval (Macro Blueprint — Hard Stop)

- [x] **User Gate 1 Sign-Off:** Approved by user on 2026-12-15 (`Proceed`).

---

## Phase 2: Connections (Connectivity, Toolchain & Handshakes)

- [x] Create `pnpm-workspace.yaml` (`allowBuilds: esbuild, sharp`) and `package.json` (`check` / `check:fast`), then run `pnpm install`
- [x] Create `tsconfig.json`, `biome.json`, `tsup.config.ts`, and `vitest.config.ts` (before enabling `config-protection`)
- [x] Configure `.agents/hooks.json` (`config-protection` + `typecheck-at-stop`) and secret-free `.agents/mcp_config.json` (`context7`)
- [x] Bundle 3 vetted SIL OFL `.ttf` fonts (`sans-regular.ttf`, `sans-semibold.ttf`, `mono-regular.ttf`, `OFL-1.1.txt`) in `assets/fonts/` and record provenance in `architecture/decisions.md`
- [x] Run `.tmp/phase2-handshake.mjs` verifying `zod` v4, `@resvg/resvg-js` (`loadSystemFonts: false`, `numOctaves = 3`), `sharp`, `satori`, `@modelcontextprotocol/sdk`, `commander`, atomic fs rename, and `stderr`-only logging
- [x] Pass `pnpm run check:fast` (`0` lint/typecheck errors), verify zero files in `src/`/`tools/`/`tests/`, update `progress.md` + `AGENTS.md`, and create clean Phase 2 baseline commit

---

## Phase 3: Organization (The 3-Layer Build)

### Phase 3 Entry Gate

- [x] Read all required Phase 3 references (`stack-matrix.md`, `spec-and-convergence.md`, `review-and-quality.md`, `caching-and-scaling.md`, `ai-and-agents.md`) and active core skills (`test-driven-development`, `requesting-code-review`, `verification-before-completion`, `systematic-debugging`) via `read_file`
- [x] Grounded against installed lockfile & SDK types (`@modelcontextprotocol/sdk@1.32.2`, `@resvg/resvg-js@2.6.2`, `commander@15.1.0`, `satori@0.65.0`, `sharp@0.35.6`, `zod@4.6.7`) and benchmarked `128×128` SVG `<pattern>` `<feTurbulence>` tiling (`65.4 ms` warm on `1600×900`)
- [x] Completed read-only Pre-Build Consistency Audit (`0 CRITICAL`, `3 HIGH` resolved in plan, `0` unmapped slices — logged in `progress.md`)

### Cross-Slice Seam Contracts, Conventions & Merge vs. Deploy Edges

- **Single Canonical Artifact:** `src/contracts/` owns all Zod v4 schemas (`ShotSpecSchema`, MCP tool schemas, `ShotgraftErrorCode`, `CliJsonEnvelope`). All downstream slices import inferred types (`import type`) from `src/contracts/` with zero hand-written duplicate types and zero `as unknown as` casts.
- **Toolchain Rules (Protected Configs — Never Edit):** ESM `NodeNext` requires explicit `.js` extensions on all relative imports; `verbatimModuleSyntax: true` requires `import type`; `noUncheckedIndexedAccess: true` requires guarding indexed lookups; Biome enforces tabs, double quotes, and sorted imports.
- **Icon Purity Seam:** `ShotSpec.typography.iconPath` stores the workspace-relative path for sidecar portability; core functions (`renderMockup`, `composeMockup`, `renderHeroBanner`) accept optional `RenderOptions` (`{ iconSvg?: string; iconBuffer?: Buffer; workspaceRoot?: string }`) so core stays pure in-memory by default while CLI/MCP resolve and sanitize `iconPath` at the boundary.
- **MCP `G06` Union Guard:** `frame_screenshot` keeps `inputPath` and `ansiText` as flat optional string properties in Zod (zero `anyOf` unions) and validates in the handler that at least one is provided (`VALIDATION_ERROR`).
- **Merge Blockers (Every Slice):** `pnpm run check` (`lint` + `typecheck` + `test` + `build`) passes with `0` errors; Guard the Bar clean; fresh read-only adversarial review passes (plus blind pass on security/public-contract slices); slice SOP, `task_plan.md`, `progress.md`, and named-file commit flushed before next slice.
- **Phase 4/5 Release Blockers (Deferred to Phase 4/5):** Full visual output audit across all 12 bezels & dark/light pairs (Phase 4); `gitleaks`, `pnpm audit`, live `apigraft grade --stdio` (`100/100 A+`), GitHub Actions CI workflow (40-char SHAs), and npm release (Phase 5).
- **Batch Cadence:** Execute `1–2` slices per batch and stop for user review/fresh-chat checkpoint.

### Vertical Feature Slices (`<= 5` Code Files per Slice)

#### Slice 1 — Canonical Contracts, Error Envelopes, Stderr Logger & Preset Catalog _(5 code files)_

- **SOP:** `architecture/contracts.md`
- **Target code files:** `src/contracts/shot-spec.ts`, `src/contracts/envelopes.ts`, `src/contracts/mcp-tools.ts`, `src/index.ts`, `src/cli.ts`
- **Tests:** `tests/contracts.test.ts`
- **Consumes:** `zod`, `commander`
- **Produces:** `ShotSpecSchema`, `ShotSpec`, `ShotSpecInput`, `CANVAS_DIMENSIONS`, `listPresets()`, `PresetCatalog`, `ShotgraftError`, `ShotgraftErrorCode`, `ERROR_EXIT_CODES`, `CliJsonEnvelope`, `okEnvelope()`, `errorEnvelope()`, `logStderr()`, `MCP_TOOL_DEFINITIONS` (all 5 Zod v4 input schemas + annotations), initial `src/index.ts` exports, working `shotgraft presets [--category <cat>] [--json]` in `src/cli.ts` (so `pnpm run build` passes from Slice 1 with zero stubs).
- **Key test cases (literal expectations):** `ShotSpecSchema` defaults; `numOctaves: 10` & `0` rejected (`VALIDATION_ERROR`); `width * pixelRatio > 4096` rejected; `preset: "custom"` requires `width`/`height`; non-convex & `|det| <= 1e-6` `perspective.quad` rejected; `listPresets()` literal counts (6 canvas, 13 frame, 7 background, 4 perspective, 4 shadow); `toJsonSchemaCompat` audit of all 5 MCP tools (`G01`–`G16`: zero `anyOf`, explicit `type`/`description`/`enum`, zero prose-enum patterns, token estimate `< 3,000`); `logStderr` redacts home paths & secrets; `shotgraft presets --json` output & exit `0`.
- [x] Create `architecture/contracts.md` SOP
- [x] Write failing `tests/contracts.test.ts` and verify RED
- [x] Implement 5 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review (blind pass on public contract)
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 1

#### Slice 2 — Security Boundary: Portable Path Containment, SVG/Input Sanitizer & Atomic Disk I/O _(4 code files)_

- **SOP:** `architecture/security.md`
- **Target code files:** `src/security/path-containment.ts`, `src/security/input-guard.ts`, `src/security/atomic-fs.ts`, `src/security/index.ts`
- **Tests:** `tests/security.test.ts`
- **Consumes:** `src/contracts/shot-spec.ts`, `src/contracts/envelopes.ts`
- **Produces:** `resolveContainedPath()`, `assertNoExternalResources()`, `sanitizeSvgContent()`, `assertFileSizeWithinLimit()`, `escapeXml()`, `readContainedFile()`, `writeFileAtomic()`, `readShotSpecSidecar()`.
- **Key test cases (literal expectations):** Rejects `../escape`, symlink outside workspace, sibling-prefix `/work/app2` vs `/work/app`, Windows reserved names (`CON`, `NUL`, `COM1.png`, `LPT9`), trailing dot/space, NTFS ADS (`file.png:stream`) with `PATH_CONTAINMENT_ERROR` (exit `3`); rejects `http://`/`https://`, SVG `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject`, `onload=`, external `href` with `EXTERNAL_RESOURCE_BLOCKED` (exit `3`); rejects `> 25 MB` with `PIXEL_LIMIT_EXCEEDED` (exit `3`); `writeFileAtomic` creates sibling temp (`0o600`), renames atomically, and preserves prior file on error; `readShotSpecSidecar` rejects invalid JSON/schema with `VALIDATION_ERROR` (exit `2`).
- [x] Create `architecture/security.md` SOP
- [x] Write failing `tests/security.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review (blind pass on security boundary)
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 2

#### Slice 3 — Perceptual OKLCH Palette Extractor, 2x Lanczos-3 Homography & ANSI Parser _(4 code files)_

- **SOP:** `architecture/engine.md`
- **Target code files:** `src/engine/oklch-palette.ts`, `src/engine/homography.ts`, `src/engine/ansi-parser.ts`, `src/index.ts`
- **Tests:** `tests/engine.test.ts`
- **Consumes:** `src/contracts/*`, `sharp`
- **Produces:** `extractOklchPalette(imageBuffer, stopCount?)`, `warpHomography(rgbaBuffer, width, height, quad, options?)`, `PERSPECTIVE_QUADS`, `isValidConvexQuad()`, `parseAnsiToLines()`, exported `extractOklchPalette` & `warpHomography` on `src/index.ts`.
- **Key test cases (literal expectations):** Seeded OKLCH `k-means++` (zero `Math.random()`) produces byte-identical 2/3/4 `#RRGGBB` stops across repeat calls on synthetic multi-band PNG; solid-color image falls back cleanly; `> 64 MP` rejected with `PIXEL_LIMIT_EXCEEDED`; corrupt image rejected with `UNSUPPORTED_FORMAT`; identity quad preserves crisp pixels; `tilt-left`/`tilt-right`/`isometric-float` 2x Lanczos-3 warp produces clean anti-aliased RGBA without NaNs or dark alpha fringes; non-convex/degenerate quad throws `VALIDATION_ERROR`; ANSI SGR parser handles 16/256/24-bit colors, bold/dim/italic, reset, control-char stripping, and `> 32,768` char cap.
- [x] Create `architecture/engine.md` SOP
- [x] Write failing `tests/engine.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 3

#### Slice 4 — Clean-Room SVG Bezels (12 Frames + `none`), 7 Backgrounds, Clamped Tiled Grain & 4 Shadows _(5 code files)_

- **SOP:** `architecture/templates.md`
- **Target code files:** `src/templates/types.ts`, `src/templates/bezels-desktop.ts`, `src/templates/bezels-terminal-mobile.ts`, `src/templates/backgrounds.ts`, `src/templates/index.ts`
- **Tests:** `tests/templates-bezels.test.ts`
- **Consumes:** `src/contracts/shot-spec.ts`, `src/security/input-guard.ts` (`escapeXml`), `src/engine/ansi-parser.ts`
- **Produces:** Clean-room SVG generators for all 13 `FrameStyle` values (`none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `terminal-ghostty`, `terminal-macos`, `vscode`, `split-diff`, `phone-pro`, `android-pixel`, `tablet`), all 7 `BackgroundPreset` values, `128×128` `<pattern>` tiled `<feTurbulence stitchTiles="stitch">` grain with dual `Math.min(9, Math.max(1, Math.trunc(numOctaves)))` clamp and deterministic `seed`, and all 4 `ShadowPreset` layers.
- **Key test cases (literal expectations):** Every one of 13 `FrameStyle`, 7 `BackgroundPreset`, and 4 `ShadowPreset` values renders valid SVG fragments; `frame.url` and `frame.title` containing `<script>&"` are XML-escaped; `split-diff` renders custom `splitLabels`; `terminal-ghostty`/`terminal-macos` render ANSI lines as SVG `<text>`/`<tspan>` without Satori; direct call with `numOctaves: 25` clamps output attribute to `numOctaves="9"`; zero `Math.random()`.
- [x] Create `architecture/templates.md` SOP
- [x] Write failing `tests/templates-bezels.test.ts` and verify RED
- [x] Implement 5 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 4

#### Slice 5 — Browser-Portable Scene Builder (`buildSceneSvg`) & Satori Flexbox Typography Overlay _(4 code files)_

- **SOP:** `architecture/templates.md` (append layout & Satori overlay section)
- **Target code files:** `src/templates/fonts.ts`, `src/templates/typography-overlay.ts`, `src/templates/scene-builder.ts`, `src/index.ts`
- **Tests:** `tests/scene-builder.test.ts`
- **Consumes:** `src/templates/*`, `src/contracts/*`, `satori`, `assets/fonts/*.ttf`
- **Produces:** `getBundledFonts()` (cached paths + `ArrayBuffer`s), `renderTypographyOverlay()` (Satori restricted strictly to optional `typography` flexbox headers/badges), `buildSceneSvg(sceneInput)` supporting all 5 `LayoutKind` values (`single`, `hero-banner`, `side-by-side`, `cascade`, `bento-grid`), exported `buildSceneSvg` on `src/index.ts`.
- **Key test cases (literal expectations):** All 5 layouts produce valid, deterministic, byte-identical browser-portable SVG strings across repeat calls; `typography` overlay emits vector `<path` glyphs via Satori using bundled OFL fonts; `single` frame without `typography` does not invoke Satori; zero `http://`/`https://` URLs anywhere in SVG; `numOctaves <= 9` enforced in final output.
- [x] Update `architecture/templates.md` SOP
- [x] Write failing `tests/scene-builder.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 5

#### Slice 6 — Core Headless Rendering Pipeline (`renderMockup`, `composeMockup`, `renderHeroBanner`) _(4 code files)_

- **SOP:** `architecture/renderer.md`
- **Target code files:** `src/renderer/rasterizer.ts`, `src/renderer/pipeline.ts`, `src/renderer/readme-assets.ts`, `src/index.ts`
- **Tests:** `tests/renderer.test.ts`
- **Consumes:** `src/contracts/*`, `src/security/input-guard.ts`, `src/engine/*`, `src/templates/*`, `@resvg/resvg-js`, `sharp`
- **Produces:** `rasterizeSvgToPng()` (`loadSystemFonts: false`, bundled `fontFiles`, `<= 4096` guard), `renderMockup()`, `composeMockup()`, `renderHeroBanner()`, `renderDarkLightPair()`, `generatePictureMarkdown()`, `canonicalizeShotSpecJson()`, completing the full `src/index.ts` public API.
- **Key test cases (literal expectations):** Real PNG output (`89504e47`) with exact pixel dimensions at `pixelRatio: 1` and `2`; `auto-mesh` extracts deterministic `paletteStops`; all 3 perspective presets (`tilt-left`, `tilt-right`, `isometric-float`) invoke `warpHomography` and produce crisp PNGs; `composeMockup` renders 2–4 inputs across `side-by-side`/`cascade`/`bento-grid`; `renderHeroBanner` produces `1600×500` PNG; repeat calls produce identical `svgString`, `paletteStops`, and canonical `.shotspec.json`; warm 2D render on `1920×1080` completes `<= 200 ms` and warm 3D render completes `<= 500 ms`; pure in-memory with zero disk writes.
- [x] Create `architecture/renderer.md` SOP
- [x] Write failing `tests/renderer.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review (blind pass on public API seam)
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 6

#### Slice 7 — Stdio MCP Server (`shotgraft mcp` — 5 `G01`–`G16`-Compliant Tools) _(4 code files)_

- **SOP:** `architecture/mcp.md`
- **Target code files:** `src/mcp/handlers.ts`, `src/mcp/server.ts`, `src/mcp/index.ts`, `src/cli.ts`
- **Tests:** `tests/mcp.test.ts`
- **Consumes:** `src/contracts/mcp-tools.ts`, `src/security/*`, `src/renderer/*`, `@modelcontextprotocol/sdk`
- **Produces:** `createShotgraftMcpServer()`, `startStdioMcpServer()`, 5 registered MCP tools (`frame_screenshot`, `create_hero_banner`, `compose_layout`, `beautify_readme`, `list_presets`), `shotgraft mcp` CLI command.
- **Key test cases (literal expectations):** MCP `tools/list` returns exactly 5 tools passing all `G01`–`G16` rules (`estimatedTokens < 3,000`, `list_presets.annotations.readOnlyHint === true`, zero `anyOf`); `frame_screenshot` works for both `inputPath` and `ansiText` and rejects missing both with `VALIDATION_ERROR`; `create_hero_banner`, `compose_layout`, and `beautify_readme` write atomic PNGs + `.shotspec.json` sidecars + GitHub `<picture>` Markdown; path traversal and `https://` inputs return `isError: true` with `PATH_CONTAINMENT_ERROR` / `EXTERNAL_RESOURCE_BLOCKED` and zero files written; `stdout` contains strictly valid JSON-RPC frames with zero stray logs.
- [x] Create `architecture/mcp.md` SOP
- [x] Write failing `tests/mcp.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review (blind pass on MCP tool/security boundary)
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 7

#### Slice 8 — CLI Render & Hero Commands (`shotgraft render` & `shotgraft hero`) _(3 code files)_

- **SOP:** `architecture/cli.md`
- **Target code files:** `src/cli/render-command.ts`, `src/cli/hero-command.ts`, `src/cli.ts`
- **Tests:** `tests/cli-render.test.ts`
- **Consumes:** `src/contracts/*`, `src/security/*`, `src/renderer/*`, `commander`
- **Produces:** `shotgraft render <inputOrSpec...> [--out] [--frame] [--bg] [--canvas] [--perspective] [--theme] [--padding] [--title] [--url] [--dark-light] [--sidecar] [--json]` and `shotgraft hero --title [--subtitle] [--badge] [--icon] [--out] [--bg] [--canvas] [--theme] [--sidecar] [--json]`.
- **Key test cases (literal expectations):** Single-image render + `--sidecar` + deterministic sidecar `.shotspec.json` replay; multi-image `composeMockup`; `--dark-light` writes `-dark.png`, `-light.png`, `.shotspec.json`, and returns `<picture>` Markdown in `--json`; `hero` with sanitized SVG `--icon`; exact exit codes (`0` success, `1` `FILE_NOT_FOUND`/`RENDER_ERROR`, `2` `VALIDATION_ERROR`, `3` `PATH_CONTAINMENT_ERROR`/`EXTERNAL_RESOURCE_BLOCKED`/`PIXEL_LIMIT_EXCEEDED`) and structured `CliJsonEnvelope` on `--json`.
- [x] Create `architecture/cli.md` SOP
- [x] Write failing `tests/cli-render.test.ts` and verify RED
- [x] Implement 3 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 8

#### Slice 9 — Safe 8-Client MCP Installer (`shotgraft install`) _(4 code files)_

- **SOP:** `architecture/installer.md`
- **Target code files:** `src/install/clients.ts`, `src/install/config-patcher.ts`, `src/install/installer.ts`, `src/cli.ts`
- **Tests:** `tests/installer.test.ts`
- **Consumes:** `src/contracts/envelopes.ts`, `src/security/atomic-fs.ts`, `commander`
- **Produces:** `SUPPORTED_CLIENTS` (8 clients: `claude-code`, `claude-desktop`, `cursor`, `vscode`, `gemini-cli`, `codex`, `windsurf`, `cline`), safe JSON & TOML patcher, `installMcpClient()`, `shotgraft install --client <client|all> [--server-name] [--command] [--dry-run] [--json]`.
- **Key test cases (literal expectations):** Installs cleanly into isolated temp homes for all 8 clients + `--client all`; preserves unrelated JSON keys and Codex TOML tables/comments; creates `.bak` before mutating existing files; repeat identical run returns `changed: false`; `--dry-run` touches zero files; rejects `__proto__`, `constructor`, `prototype`, control chars, and TOML bracket/newline injection without mutating disk.
- [x] Create `architecture/installer.md` SOP
- [x] Write failing `tests/installer.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review (blind pass on config patcher)
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 9

#### Slice 10 — Agent Skill (`skills/shotgraft/SKILL.md`) & Compiled-Binary E2E Integration Suite _(1 deliverable file + E2E test)_

- **SOP:** `architecture/skill.md`
- **Target files:** `skills/shotgraft/SKILL.md`, `tests/e2e-integration.test.ts`
- **Consumes:** Built `dist/index.js`, `dist/cli.js`, `assets/fonts/*`, `skills/shotgraft/SKILL.md`
- **Produces:** Packaged `skills/shotgraft/SKILL.md` + compiled-binary E2E verification covering `dist/cli.js` cold start (`<= 500 ms`), `render`, `hero`, `presets`, `install --dry-run`, live stdio MCP JSON-RPC roundtrip over `dist/cli.js mcp`, and live negative-path CLI error envelope + `stderr` JSON log proof.
- [x] Create `architecture/skill.md` SOP
- [x] Write failing `tests/e2e-integration.test.ts` and verify RED
- [x] Author `skills/shotgraft/SKILL.md` and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice 10

### Phase 3 Convergence Slices

#### Convergence Slice C1 (`CRITICAL` `contradicts` — `findings.md` §1–§2, `architecture/schemas.md` §2 & §5) — Fix 2D Bezel Layering & Single-Pass Underlay _(5 code files + `package.json`)_

- **SOPs:** `architecture/templates.md`, `architecture/renderer.md`
- **Target code files:** `src/templates/types.ts`, `src/templates/bezels-desktop.ts`, `src/templates/bezels-terminal-mobile.ts`, `src/templates/scene-builder.ts`, `src/renderer/pipeline.ts` (+ `package.json`)
- **Tests:** `tests/renderer.test.ts` (pixel-level verification across all 13 `FrameStyle` values, `split-diff` divider, and `phone-pro` sensor cutout)
- **Fix:** Split `BezelRenderOutput` into `backBody` / `frontBody` (+ `topCornerRadius` / `bottomCornerRadius` on `BezelContentBox`) and `layerMode?: "full" | "underlay" | "overlay"` in `buildSceneSvgWithMeta` so 2D fast-path composites `underlayRgba` → per-corner masked `resolvedSlots` → optional `frontOverlayRgba`. Order `package.json` `"check"` as `pnpm run check:fast && pnpm run build && pnpm run test` to eliminate parallel `tsup` contention during `vitest run`.
- [x] Update `architecture/templates.md` and `architecture/renderer.md`
- [x] Write failing pixel-level test in `tests/renderer.test.ts` and verify RED
- [x] Implement 5 code files + `package.json` and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice C1

#### Convergence Slice C2 (`HIGH` `contradicts` — `architecture/schemas.md` §5.4 lines 273 & 276) — Dark/Light Frame Pairing & `PIXEL_LIMIT_EXCEEDED` Exit-3 Alignment _(4 code files)_

- **SOPs:** `architecture/contracts.md`, `architecture/renderer.md`
- **Target code files:** `src/contracts/shot-spec.ts`, `src/renderer/pipeline.ts`, `src/security/atomic-fs.ts`, `src/renderer/readme-assets.ts`
- **Tests:** `tests/renderer.test.ts`, `tests/security.test.ts`
- **Fix:** Export `getShotSpecErrorCode()` to map `> 4096×4096` canvas schema violations to `PIXEL_LIMIT_EXCEEDED` (exit `3`) in `parseShotSpec()` and `readShotSpecSidecar()`; pair `macos-dark` / `macos-light` in `renderDarkLightPair()` when `frame.style` is omitted or one of `macos-dark`/`macos-light`.
- [x] Update `architecture/contracts.md` and `architecture/renderer.md`
- [x] Write failing tests in `tests/renderer.test.ts` and `tests/security.test.ts` and verify RED
- [x] Implement 4 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Flush `task_plan.md`, `progress.md`, and commit Slice C2

#### Convergence Slice C3 (`HIGH` `partial`/`contradicts` — `architecture/schemas.md` §5.4 line 271) — Pre-Read `outputPath` Containment & Final Convergence Verification _(3 code files)_

- **SOPs:** `architecture/mcp.md`, `architecture/cli.md`
- **Target code files:** `src/mcp/handlers.ts`, `src/cli/render-command.ts`, `src/cli/hero-command.ts`
- **Tests:** `tests/mcp.test.ts`, `tests/cli-render.test.ts`
- **Fix:** Pre-validate `outputPath` and derived sidecar/dark-light paths with `resolveContainedPath()` before reading inputs or rendering so unsafe output paths abort before any disk read or render.
- [x] Update `architecture/mcp.md` and `architecture/cli.md`
- [x] Write failing pre-read containment tests and verify RED
- [x] Implement 3 code files and verify GREEN + `pnpm run check`
- [x] Pass Guard the Bar + fresh read-only adversarial review
- [x] Re-run Pre-Checkpoint Convergence Audit (`Converged`), flush docs, and commit Slice C3

### Pre-Checkpoint Convergence Audit (Append-Only)

- [x] Run Convergence Audit (`references/spec-and-convergence.md`, Section 5) across `src/`, `tests/`, `skills/` against `AGENTS.md`, `findings.md`, `architecture/schemas.md`, and `task_plan.md`; record `Converged` in `progress.md` (or append `### Phase 3 Convergence Slices` if gaps exist) and STOP at Phase 3 Checkpoint

---

## Phase 4: Polish (Headless Visual Output, Payload Copy & Ergonomics Audit)

### Phase 4 Entry Gate (Headless Scope & Governance)

- [x] Confirm headless Cycle 1 scope (`Layer 1 Frontend` deferred to Cycle 2 `Backlog B-001`; web UI skills `impeccable`, `web-design-guidelines`, and `vercel-react-best-practices` remain dormant per `findings.md` §5) and load Phase 4 audit governance (`references/review-and-quality.md`, `verification-before-completion`, `requesting-code-review`, active `architecture/*.md` SOPs, and `skills/shotgraft/SKILL.md`).

### Audit 4A — Real Visual Finish Gate (Rendered PNG & SVG Fidelity via `.tmp/phase4-audit/`)

- [x] Generate a compiled-artifact visual gallery in `.tmp/phase4-audit/` (ignored by git) using `dist/index.js` and `dist/cli.js` against realistic high-contrast UI screenshots and ANSI terminal output, and visually inspect rendered PNG captures via multimodal `read_file` (never relying on mechanical unit tests alone).
- [x] **13 `FrameStyle` Bezels:** Inspect `none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `terminal-ghostty`, `terminal-macos`, `vscode`, `split-diff`, `phone-pro`, `android-pixel`, and `tablet` for titlebar/traffic-light spacing, URL pill legibility, `split-diff` center divider & labels, `phone-pro` Dynamic Island clearance, `borderRing` crispness, and asymmetric bottom corner masking with zero screenshot obstruction.
- [x] **Dark/Light `<picture>` Pairs:** Inspect matched `-dark.png` and `-light.png` outputs from `shotgraft render --dark-light` and MCP `beautify_readme` confirming distinct `macos-dark` / `macos-light` pairing, background separation, and chrome contrast.
- [x] **7 Backgrounds, 4 Shadows & Clamped Tiled Grain:** Inspect all 7 `BackgroundPreset` values (`auto-mesh`, `obsidian-matte`, `archival-paper`, `dot-grid`, `cosmic-aurora`, `transparent`, `custom-gradient`), all 4 `ShadowPreset` values (`none`, `soft`, `studio`, `dramatic`), and `128×128` tiled `<feTurbulence numOctaves="3">` grain for clean alpha edges, shadow feathering, and absence of visible tile seams.
- [x] **3D Homography Sharpness:** Inspect `tilt-left`, `tilt-right`, and `isometric-float` on dense UI text verifying 2x-supersampled Lanczos-3 sharpness with zero dark alpha fringes, jaggies, or clipped corners.
- [x] **Multi-Slot Layouts & Satori Hero Banners:** Inspect `hero-banner` (`1600×500` with badge, title, subtitle, sanitized SVG icon), `og-card` (`1200×630`), `side-by-side`, `cascade`, and `bento-grid` (`2` and `3` columns) for typography hierarchy, wrapping balance, icon alignment, and zero overflow; verify `buildSceneSvg` emits valid browser-portable SVG (`numOctaves <= 9`, zero external URLs).

### Audit 4B — Outward-Facing Payload, Copy & CLI/MCP Ergonomics

- [x] **CLI `--help` & Human Output:** Run compiled `dist/cli.js --help` and `<cmd> --help` for `render`, `hero`, `presets`, `mcp`, and `install`; verify flag parity with `architecture/cli.md` and `skills/shotgraft/SKILL.md`, concise non-`--json` summaries, and zero leaked internal stack traces or spec jargon.
- [x] **CLI `--json` & Error Envelopes (5 States):** Audit success, empty/missing input (exit `1`), validation error (exit `2`), path containment / external resource / pixel-limit blocks (exit `3`), and render/install errors (exit `1`) for actionable messages and zero `os.homedir()` or secret leakage.
- [x] **MCP Tool Copy & Payloads:** Inspect live compiled `dist/cli.js mcp` `tools/list` (`G01`–`G16` copy clarity, zero prose-enum patterns, `< 3,000` tokens) and tool output JSON / GitHub `<picture>` Markdown formatting.
- [x] **Agent Skill (`skills/shotgraft/SKILL.md`) & Package Metadata:** Audit YAML frontmatter hygiene (including removing leading blank line inside `---` if present), exact CLI/MCP parity, routing clarity, and `package.json` publish metadata (`description`, `keywords`, `bin`, `exports`, `files`).

### Audit 4C — Targeted Polish Remediation (Conditional — Only If Audits 4A/4B Find Defects)

- [x] Remediate any visual, layout, copy, or ergonomics defects uncovered in Audits 4A–4B in small slices (`<= 5` code files per slice), updating touched SOPs first, adding regression tests for behavioral changes, re-capturing before/after PNGs via `read_file`, and parking out-of-scope ideas in `findings.md` (`## Backlog (Future Cycles)`).
- [x] Run canonical `pnpm run check`, enforce Guard the Bar, and run a fresh read-only adversarial review on any Phase 4 code edits.

### Phase 4 Checkpoint — Stop

- [x] Log visual finish-gate results, copy/ergonomics audit evidence, and fresh `pnpm run check` proof in `progress.md`, commit any Phase 4 polish changes cleanly, and **STOP** for explicit user sign-off before reading Phase 5 skills and expanding Phase 5.

---

## Phase 5: Execution (Gate 2 & Release)

### Phase 5 Entry Gate (Skills, Deploy Rule & Tooling Grounding)

- [x] Read `references/caching-and-scaling.md`, `references/skills-and-safety.md` (Deploy Rule), `references/review-and-quality.md`, `requesting-code-review`, and `verification-before-completion` via `read_file`; confirmed headless npm package (`Layer 5`), local CPU execution (`Layer 6`), and GitHub Actions CI (`Layer 7`) scope (zero cloud platform packs or infra MCPs required in Cycle 1).
- [x] Verified local release tooling: `gitleaks`, `gh`, `npm`, `pnpm`, and sibling `d:\Projects\apigraft\dist\cli.js` present; `.github/workflows/` and root `README.md` to be authored in Stage 5A; zero `git remote` configured yet.

### Stage 5A — Release Infrastructure, Package Hygiene & Operations Runbook

- [x] Create `.github/workflows/ci.yml` with `permissions: contents: read`, 40-char pinned Action SHAs (`actions/checkout`, `pnpm/action-setup`, `actions/setup-node`, `gitleaks/gitleaks-action`), running exact canonical `pnpm run check` and `gitleaks` on PRs and pushes to `main`.
- [x] Author concise root `README.md` (installation, programmatic library, CLI, 8-client MCP setup, security bounds — zero internal spec jargon) and inspect `npm pack --dry-run` tarball manifest (`dist/`, `assets/fonts/`, `skills/shotgraft/SKILL.md`, `README.md`, `package.json`; confirm zero `.env*`, `.tmp/`, `tests/`, `.agents/`, or secrets included).
- [x] Finalize `architecture/maintenance.md` with canonical `pnpm run check` + CI parity, secret & dependency hygiene (`gitleaks`, `pnpm audit`), npm release steps, post-publish rollback procedure (`npm deprecate` / patch release / `npm unpublish` window + numeric vs-baseline rollback criteria: `> 0` test/check failures, `> 200 ms` warm 2D or `> 500 ms` warm 3D p95, or `< 100/100` MCP grade), and Deferred-layer revisit triggers synced with `findings.md`.

### Stage 5B — Production Readiness Gate (Gate 2) & Final Security Audit

- [x] **Canonical Check & Guard the Bar:** Run fresh `pnpm run check` (`biome`, `tsc`, `tsup`, `vitest run`) confirming `0` errors, `0` warnings, `0` Guard-the-Bar loosenings, and untouched protected configs (`tsconfig.json`, `biome.json`, `tsup.config.ts`, `vitest.config.ts`).
- [x] **Secret Scan & Dependency Audit:** Run `gitleaks detect --source . --verbose` (working tree + full git history) and `pnpm audit --audit-level=moderate`; verify `0` leaked secrets and `0` unaddressed High/Critical vulnerabilities (log any accepted dev-only waivers in `architecture/decisions.md`).
- [x] **Compiled-Binary, Live Negative-Path & `apigraft grade` Smoke Tests (`Steps → Explicit Success Criteria → Cleanup`):**
  - Run compiled `dist/cli.js` across `presets`, `render`, `hero`, `install --client all --dry-run`, and live negative-path errors (`../escape.png`, `https://example.com/a.png`, missing file), confirming both actionable CLI JSON error envelopes (`stdout`) and correlated redacted JSON logs (`stderr`) with zero `os.homedir()` or secret leaks.
  - Run live `node d:\Projects\apigraft\dist\cli.js grade --stdio "node dist/cli.js mcp"` confirming **`100 / 100` (`A+`)**, `0` deductions across `G01`–`G16`, `toolCount = 5`, `estimatedTokens <= 3,000`.
  - Inspect packed tarball (`npm pack --dry-run` + isolated temp-dir `npm pack` extraction & cleanup) confirming all runtime assets (`dist/*`, `assets/fonts/*.ttf`, `assets/fonts/OFL-1.1.txt`, `skills/shotgraft/SKILL.md`, `README.md`) load cleanly.
- [x] **Gate 2 N/A & Deferred Boundary Accounting:** Record explicit `Local Checks` (`PASS | FAIL`) vs. `Target Acceptance` (`VERIFIED | NOT PERFORMED | N/A`) in `progress.md`, documenting why web-only Gate 2 items (OAuth/cookies, multi-tenant DB/RLS/migrations/backups, server pricing/webhooks, HTTP perimeter headers, rate limiting, HTTP `/healthz/*` probes/autoscaling, cloud cost caps, and physical GUI/hardware Co-Pilot Live Verification) are `N/A` / `Deferred` per `findings.md`.
- [x] **Final Adversarial & Blind Pre-Gate 2 Review:** Dispatch fresh read-only adversarial reviewer (`requesting-code-review` + `references/review-and-quality.md`, with blind pass on CI workflow, packaging, and security boundaries); fix any surviving findings and re-run `pnpm run check`.
- [x] **Gate 2 Hard Stop:** Commit Stage 5A/5B artifacts cleanly (named files only, clean `git status`), record full Gate 2 evidence in `progress.md`, and **STOP** for explicit user approval before any `git push` or `npm publish` (Deploy Rule).

### Stage 5C — Release Execution & Handoff (Only After Explicit User Approval)

- [x] Verify Deploy Rule prerequisites (`git status` clean, `.gitignore` + `package.json` `files` verified, committed code only), create public GitHub repo `zeedan27/shotgraft`, push `main` (`6cd8dd2`), verify green CI (`49852317768`), update `Target Acceptance` in `progress.md` and `AGENTS.md` (`npm publish` deferred pending user `npm login`), and recommend `/learn` to persist project learnings.

---

## Post-Launch Continuation — Track B (Fast-Path Anneal)

- [x] **Native-Resolution 3D Perspective Warp (`e087c14`):** Eliminated the `560px` downscale/upscale blur in `src/renderer/pipeline.ts` (`warpW = Math.min(outWidth, 1600)`, hybrid `sharp` foreground path `isHybridSlotPath`) and optimized `src/engine/homography.ts` (`lanczos2`/`lanczos3` `1024`-bin LUTs, incremental scanline homography, `supersample === 1` exact 2D prefix-sum opaque fast path). Verified via TDD regression tests (`tests/renderer.test.ts`, `tests/engine.test.ts`), visual `1600×900` `tilt-left` capture (`~358 ms` warm 3D, `~120 ms` warm 2D), adversarial review (`2f009699`), `pnpm run check` (`89/89`), and green CI run `51958641395`.
