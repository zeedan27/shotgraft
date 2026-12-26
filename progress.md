# shotgraft — Progress & Verification Log

## Cycle 1 — Phase 0: Initialization (2026-12-15)

### Actions Completed

- Initialized git repository on `main` (`git init -b main`).
- Created `.gitignore` and `.env.example` (variable names only, zero secrets).
- Created root `AGENTS.md` from `AGENTS.template.md` (`92` lines, no YAML frontmatter).
- Created `task_plan.md`, `findings.md`, and `progress.md` capturing the full `shotgraft` blueprint and all 5 mandatory engineering constraints.
- Created `architecture/schemas.md`, `architecture/decisions.md` (`ADR-001` through `ADR-005`), and `architecture/maintenance.md`.

### Tooling & Skill Inventory Verification

Verified installed locally in `C:\Users\Zeedan\.gemini\config\skills` and `C:\Users\Zeedan\.agents\skills`:

- **Universal Core Skills (5/5):** `scope`, `verification-before-completion`, `systematic-debugging`, `test-driven-development`, `requesting-code-review`.
- **UI & Frontend Skills (5/5):** `impeccable`, `design-taste-frontend`, `frontend-design`, `web-design-guidelines`, `vercel-react-best-practices`.
- **Optional Skills:** `last30days` (installed); `subagent-driven-development` (not installed — optional, only needed if Phase 3 uses parallel subagent slices).
- **MCP Servers:** `context7` (available in active MCP server list).

### Hard Halt Verification

- `src/`, `tools/`, `tests/`, and `package.json` do **not** exist (Gate 1 not yet passed).
- Verified via `git status --short` and recursive directory listing:
  - Git initialized on `main` (`D:/Projects/shotgraft/.git/`).
  - Exact Phase 0 file set present: `.gitignore`, `.env.example`, `AGENTS.md`, `task_plan.md`, `findings.md`, `progress.md`, `architecture/schemas.md`, `architecture/decisions.md`, `architecture/maintenance.md`.
  - Phase 0 Complete — stopped at Phase 0 → Subphase 1A boundary awaiting user confirmation.

---

## Cycle 1 — Subphase 1A: Functional, Stack & Data Specification (2026-12-15)

### Actions Completed

- Confirmed all 5 Subphase 1A `/grill-me` discovery decisions (`Proceed` accepting recommended defaults):
  1. Cycle 1 ships headless core (`renderMockup` library, `ShotSpec` v1.0, CLI, stdio MCP server, `SKILL.md`); Visual Web Studio deferred to Cycle 2 (`Backlog B-001`).
  2. Core `buildSceneSvg` emits browser-portable SVG strings for Cycle 2 Studio reuse.
  3. Pure TypeScript 2x-supersampled Lanczos-3 inverse projective homography kernel; bundled SIL OFL `.ttf` fonts (`loadSystemFonts: false`); `satori` restricted strictly to optional flexbox text overlays.
  4. Single `shotgraft` ESM package mirroring `apigraft` (`pnpm`, TypeScript 5.x, Node `>= 22.13.0`, Zod v4, Biome, Vitest, `tsup`, Commander, `@modelcontextprotocol/sdk`, 8-client `install`).
  5. T1 Production tier, zero outbound network I/O, strict workspace path containment, `<= 200 ms` warm 2D / `<= 500 ms` warm 3D render targets, `100/100 A+` target on `apigraft grade`.
- Updated `AGENTS.md` Project Facts (`92` lines, no YAML frontmatter).
- Finalized `findings.md` (zero `[NEEDS CLARIFICATION]` tags, complete 12-Layer Decision Table, Measurable Thresholds, T1+ Threat Model, and Backlog).
- Locked `architecture/schemas.md` (`ShotSpec` v1.0, library exports, `G01`–`G16` MCP tool contracts, CLI contracts, `WHEN → THEN` requirements, and hard invariants) and promoted `ADR-001`–`ADR-006` in `architecture/decisions.md`.
- Updated `task_plan.md` with Gate 1 Macro Blueprint (Subphase 1B marked skipped for headless Cycle 1).
- Verified: `0` `[NEEDS CLARIFICATION` tags in `findings.md`, `architecture/schemas.md`, `architecture/decisions.md`; `AGENTS.md` is `86` lines (`< 200`, no YAML frontmatter); `src`, `tools`, `tests`, and `package.json` all absent (Gate 1 Hard Halt enforced).

---

## Cycle 1 — Phase 2: Connections (2026-12-15)

### Toolchain & Dependencies Installed (`pnpm v11.5.1`, Node `v26.13.0`)

- Runtime dependencies: `@modelcontextprotocol/sdk@1.32.2`, `@resvg/resvg-js@2.6.2`, `commander@15.1.0`, `satori@0.65.0`, `sharp@0.35.6`, `zod@4.6.7`.
- Dev dependencies: `@biomejs/biome@2.6.11`, `@types/node@26.6.12`, `@vitest/coverage-v8@5.1.2`, `tsup@9.0.0`, `tsx@4.23.16`, `typescript@5.9.3`, `vitest@5.1.2`.
- Configs & hooks: `tsconfig.json`, `biome.json`, `tsup.config.ts`, `vitest.config.ts`, `pnpm-workspace.yaml`, `.agents/hooks.json` (`config-protection` + `typecheck-at-stop`), `.agents/mcp_config.json` (secret-free `context7`).

### Bundled SIL OFL-1.1 Font Provenance (`assets/fonts/`)

- `sans-regular.ttf` (`309,828` bytes, magic `00010000`) ← `inter-font@3.19.0` (`package/ttf/Inter-Regular.ttf`)
- `sans-semibold.ttf` (`315,756` bytes, magic `00010000`) ← `inter-font@3.19.0` (`package/ttf/Inter-SemiBold.ttf`)
- `mono-regular.ttf` (`210,312` bytes, magic `00010000`) ← `source-code-pro@2.42.0` (`package/TTF/SourceCodePro-Regular.ttf`)
- License: `assets/fonts/OFL-1.1.txt`

### Engine & SDK Handshake Results (`node .tmp/phase2-handshake.mjs`)

- `zod` v4 parse + `z.toJSONSchema`: `"object"` (OK)
- `@resvg/resvg-js` (`loadSystemFonts: false`, `numOctaves=3`, `seed=42`): `1600x500` PNG (`89504e47`), `coldMs: 585.5`, `warmMs: 550.4` _(Note for Phase 3: full-canvas `feTurbulence` takes ~400 ms on CPU; use a cached/pre-tiled noise pattern in Phase 3 so 2D renders stay `<= 200 ms`)_
- `sharp` RGBA decode/re-encode (`limitInputPixels: 67_108_864`): `4` channels (OK)
- `satori` flexbox overlay with bundled `sans-semibold.ttf`: `<svg` with `<path` glyph outlines (OK)
- `@modelcontextprotocol/sdk` & `commander` imports + atomic `fs.renameSync` + `stderr`-only JSON logging: OK
- Zero files in `src/`, `tools/`, or `tests/` (`False`, `False`, `False`).

---

## Cycle 1 — Phase 3 Entry: Expanded Plan & Pre-Build Consistency Audit (2026-12-15)

### Phase 3 Skills & Empirical Grounding Loaded

- Read all required Phase 3 references (`stack-matrix.md`, `spec-and-convergence.md`, `review-and-quality.md`, `caching-and-scaling.md`, `ai-and-agents.md`) and active core skills (`test-driven-development`, `requesting-code-review`, `verification-before-completion`, `systematic-debugging`) via `read_file`.
- Grounded against installed lockfile & SDK types (`@modelcontextprotocol/sdk@1.32.2`, `@resvg/resvg-js@2.6.2`, `commander@15.1.0`, `satori@0.65.0`, `sharp@0.35.6`, `zod@4.6.7`).
- Benchmarked `@resvg/resvg-js@2.6.2` `128×128` SVG `<pattern>` `<feTurbulence stitchTiles="stitch">` on `1600×900`: `69.2 ms` cold / `65.4 ms` warm (resolving Phase 2's `550 ms` full-canvas `feTurbulence` bottleneck while remaining 100% browser-portable SVG).
- Verified `@modelcontextprotocol/sdk@1.32.2` `toJsonSchemaCompat` with `zod@4.6.7` emits clean `G01`–`G16`-compliant JSON Schema (`type`, `description`, `enum`, zero `anyOf`).

### Pre-Build Consistency Audit (Strictly Read-Only)

- **Result:** `0 CRITICAL`, `3 HIGH` resolved in `task_plan.md`, `0` unmapped slices.
  1. `HIGH` (`tsup` dual entrypoint `src/index.ts` + `src/cli.ts` in `pnpm run build`) → Slice 1 delivers real `src/index.ts` + working `shotgraft presets` in `src/cli.ts` (zero stubs).
  2. `HIGH` (`ShotSpec.typography.iconPath` vs. pure in-memory core) → resolved via optional `RenderOptions` (`iconSvg` / `iconBuffer` / explicit `workspaceRoot`).
  3. `HIGH` (full-canvas `feTurbulence` `550 ms` > `200 ms` threshold) → resolved via `128×128` tiled SVG `<pattern>` grain (`65.4 ms` warm).
  4. Guarded `frame_screenshot` (`inputPath` OR `ansiText`) as flat optional Zod fields + handler validation to preserve `G06` zero-`anyOf` compliance.
- **Halt Status:** Stopped before Slice 1 per user request; zero files in `src/`, `tools/`, or `tests/`.

---

## Cycle 1 — Phase 3, Slice 1: Canonical Contracts, Envelopes & Presets CLI (2026-12-15)

### Implemented & Verified

- **SOP:** [architecture/contracts.md](file:///d:/Projects/shotgraft/architecture/contracts.md)
- **Code (5/5 files):** `src/contracts/shot-spec.ts`, `src/contracts/envelopes.ts`, `src/contracts/mcp-tools.ts`, `src/index.ts`, `src/cli.ts`
- **Tests:** `tests/contracts.test.ts` (`10/10` passing; TDD RED verified before implementation).
- **Canonical Check (`pnpm run check`):** `biome check .` (`22` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`10/10` passed), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Compiled CLI Smoke:** `node dist/cli.js presets --category frame --json` exited `0` with `{ "ok": true, "data": { "frame": [13 items] } }`.
- **Adversarial & Blind Reviews:** Passed Guard the Bar; fixed all 5 review findings (`errorEnvelope` redaction on `ShotgraftError`, `logStderr` `Error` serialization & reserved-key protection, `FrameScreenshotInputSchema` requiring `inputPath` or `ansiText`, `CommanderError` bare-help/duplicate-stderr handling, and Windows case-insensitive `isExecutedDirectly` check).

---

## Cycle 1 — Phase 3, Slice 2: Security Boundary (2026-12-15)

### Implemented & Verified

- **SOP:** [architecture/security.md](file:///d:/Projects/shotgraft/architecture/security.md)
- **Code (4/4 files):** `src/security/path-containment.ts`, `src/security/input-guard.ts`, `src/security/atomic-fs.ts`, `src/security/index.ts`
- **Tests:** `tests/security.test.ts` (`8/8` passing; `18/18` total suite passing; TDD RED verified before implementation).
- **Canonical Check (`pnpm run check`):** `biome check .` (`28` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`18/18` passed), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Adversarial & Blind Reviews:** Passed Guard the Bar; hardened all findings (`lstatSync` dangling-symlink rejection, XML/CSS escape decoding + root `<svg>` check + non-fragment `href`/`url()`/@import/SMIL blocking in `sanitizeSvgContent`, and FD-bounded chunked reads via `openSync`/`fstatSync` in `readContainedFile`).

---

## Cycle 1 — Phase 3, Slice 3: Engine Math (OKLCH, 2x Lanczos-3 Homography & ANSI) (2026-12-15)

### Implemented & Verified

- **SOP:** [architecture/engine.md](file:///d:/Projects/shotgraft/architecture/engine.md)
- **Code (4/4 files):** `src/engine/oklch-palette.ts`, `src/engine/homography.ts`, `src/engine/ansi-parser.ts`, `src/index.ts`
- **Tests:** `tests/engine.test.ts` (`11/11` passing; `29/29` total suite passing; TDD RED verified before implementation).
- **Canonical Check (`pnpm run check`):** `biome check .` (`33` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`29/29` passed), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Adversarial Review:** Passed Guard the Bar; fixed all findings (SGR `48;5`/`48;2` background skipping, colon-delimited ECMA-48 CSI parsing `38:2::r:g:b`, preserving extracted centroids when `distinctColors < stopCount`, falsifying multi-band color check in `tests/engine.test.ts`, and `isValidConvexQuad()` naming alignment in `task_plan.md`).

---

## Cycle 1 — Phase 3, Slice 4: Clean-Room SVG Bezels, Backgrounds, Grain & Shadows (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/templates.md](file:///d:/Projects/shotgraft/architecture/templates.md)
- **Code (5/5 files):** `src/templates/types.ts`, `src/templates/bezels-desktop.ts`, `src/templates/bezels-terminal-mobile.ts`, `src/templates/backgrounds.ts`, `src/templates/index.ts`
- **Tests:** `tests/templates-bezels.test.ts` (`7/7` passing; `36/36` total suite passing; TDD RED verified before implementation).
- **Canonical Check (`pnpm run check`):** `biome check .` (`40` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`36/36` passed), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Adversarial Review:** Passed Guard the Bar; fixed all 4 Standards findings (removed redundant dashed line in `split-diff`, removed dead `?? fallback[2]` in `normalizeStops`, added `clampFinite` for all numeric inputs, and fixed `vscode` border contrast under `theme: "light"`).

---

## Cycle 1 — Phase 3, Slice 5: Browser-Portable Scene Builder & Satori Typography Overlay (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/templates.md](file:///d:/Projects/shotgraft/architecture/templates.md) (Sections 3–5)
- **Code (5 files):** `src/templates/fonts.ts`, `src/templates/typography-overlay.ts`, `src/templates/scene-builder.ts`, `src/templates/index.ts`, `src/index.ts`
- **Tests:** `tests/scene-builder.test.ts` (`8/8` passing; `44/44` total suite passing; TDD RED verified before implementation).
- **Canonical Check (`pnpm run check`):** `biome check .` (`44` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`44/44` passed across `5` files), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Adversarial Review:** Passed Guard the Bar; resolved all findings (removed barrel import from `scene-builder.ts` by moving `renderBezel` into `scene-builder.ts` so `buildSceneSvg` stays 100% browser-portable with zero Node/Satori imports; added XML/CSS escape decoding + non-fragment `href`/`url()` blocking in `validateAndExtractOverlayInner`; added positive finite dimension validation in `renderTypographyOverlay`; respected `columns: 3` on 3-slot `bento-grid`).

---

## Cycle 1 — Phase 3, Slice 6: Core Headless Rendering Pipeline (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/renderer.md](file:///d:/Projects/shotgraft/architecture/renderer.md)
- **Code (5 files):** `src/templates/scene-builder.ts`, `src/renderer/rasterizer.ts`, `src/renderer/pipeline.ts`, `src/renderer/readme-assets.ts`, `src/index.ts`
- **Tests:** `tests/renderer.test.ts` (`9/9` passing; `53/53` total suite passing; TDD RED verified before implementation).
- **Performance (`1920×1080` warm renders):** 2D `169.81 ms` (`<= 200 ms` target); 3D `445.2 ms` (`<= 500 ms` target).
- **Canonical Check (`pnpm run check`):** `biome check .` (`49` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`53/53` passed across `6` files), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`).
- **Adversarial & Blind Seam Review:** Passed Guard the Bar & blind pass on `src/index.ts` vs `architecture/schemas.md` §2; resolved all findings (fixed regex backtracking on `href`/`url()` in `scene-builder.ts`, layered `bgRgba -> slotComposites (with dest-in rounded mask) -> fgChromeRgba` so `sensorCutout`/`borderRing`/`split-diff` divider/rounded corners are preserved, routed `cascade` multi-slot to `resvg`, downscaled `> 4096` inputs in `validateImageBuffer`, enabled `iconSvg`/`iconBuffer` without `spec.typography`, and added edge-case tests).

---

## Cycle 1 — Phase 3, Slice 7: Stdio MCP Server (`shotgraft mcp`) (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/mcp.md](file:///d:/Projects/shotgraft/architecture/mcp.md)
- **Code (4 files):** `src/mcp/handlers.ts`, `src/mcp/server.ts`, `src/mcp/index.ts`, `src/cli.ts` (`shotgraft mcp [--workspace <dir>]`)
- **Tests:** `tests/mcp.test.ts` (`7/7` passing; `60/60` total suite passing; TDD RED verified before implementation).
- **Live Compiled Stdio Smoke (`node dist/cli.js mcp` via `StdioClientTransport`):** `5` tools (`frame_screenshot`, `create_hero_banner`, `compose_layout`, `beautify_readme`, `list_presets`), `1,826` estimated tokens (`< 3,000`), zero `anyOf`, `readOnlyHint: true` on `list_presets`, clean JSON-RPC `stdout`.
- **Canonical Check (`pnpm run check`):** `biome check .` (`54` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`60/60` passed across `7` files), `tsup` ESM + DTS build (`dist/cli.js`, `dist/index.js`).
- **Adversarial & Blind MCP Boundary Review:** `NO CRITICAL/HIGH FINDINGS`; resolved MEDIUM (`withFileTypes: true` + `entry.isFile()` in `beautify_readme` so subdirectories/symlinks in `inputDir` are skipped) and LOW (added `writeSidecar: false`, `ansiText: ""`, and non-file directory test coverage).

---

## Cycle 1 — Phase 3, Slice 8: CLI Render & Hero Commands (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/cli.md](file:///d:/Projects/shotgraft/architecture/cli.md)
- **Code (3 files):** `src/cli/render-command.ts`, `src/cli/hero-command.ts`, `src/cli.ts` (`shotgraft render` & `shotgraft hero`)
- **Tests:** `tests/cli-render.test.ts` (`5/5` passing; `65/65` total suite passing; TDD RED verified before implementation).
- **Compiled CLI Help Smoke (`node dist/cli.js render --help` & `hero --help`):** Exit `0` with all documented options.
- **Canonical Check (`pnpm run check`):** `biome check .` (`58` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`65/65` passed across `8` files), `tsup` ESM + DTS build (`dist/cli.js`, `dist/index.js`).
- **Adversarial Review:** `NO CRITICAL/HIGH FINDINGS`; resolved MEDIUM (`parsePadding` `/^\d+$/` check rejecting `""`/`"   "`, and rejecting `--dark-light` during `.shotspec.json` sidecar replay with `VALIDATION_ERROR`).

---

## Cycle 1 — Phase 3, Slice 9: Safe 8-Client MCP Installer (`shotgraft install`) (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/installer.md](file:///d:/Projects/shotgraft/architecture/installer.md)
- **Code (4 files):** `src/install/clients.ts`, `src/install/config-patcher.ts`, `src/install/installer.ts`, `src/cli.ts` (`shotgraft install`)
- **Tests:** `tests/installer.test.ts` (`8/8` passing; `73/73` total suite passing; TDD RED verified before implementation).
- **Compiled CLI Smoke:** `node dist/cli.js install --help` (`0`), `node dist/cli.js install --client all --dry-run --json` (`0`, 8 clients), `node dist/cli.js install --client cursor --server-name __proto__ --json` (`2`, `VALIDATION_ERROR`).
- **Canonical Check (`pnpm run check`):** `biome check .` (`63` files, `0` errors), `tsc --noEmit` (`0` errors), `vitest run` (`73/73` passed across `9` files), `tsup` ESM + DTS build (`dist/cli.js`, `dist/index.js`).
- **Adversarial & Blind Config-Patcher Reviews:** Passed Guard the Bar; resolved all findings (two-pass fail-closed `--client all` atomicity in `installer.ts`, `INSTALL_ERROR` wrapping around `readFileSync`/`writeFileAtomic`, `rootKey` identifier validation, `[[array_of_tables]]` boundary stop, multi-line TOML `args` span replacement, conflicting dotted/inline TOML key rejection, and expanded negative-path tests).

---

## Cycle 1 — Phase 3, Slice 10: Agent Skill & Compiled-Binary E2E Suite (2026-12-16)

### Implemented & Verified

- **SOP:** [architecture/skill.md](file:///d:/Projects/shotgraft/architecture/skill.md)
- **Deliverable & Code:** `skills/shotgraft/SKILL.md`, `src/cli.ts` (lazy-loaded `render-command`, `hero-command`, `mcp`, `installer`, and `shot-spec` so `--help`, `presets`, and `install` start without loading native/SDK heavy modules)
- **Tests:** `tests/e2e-integration.test.ts` (`6/6` passing; `79/79` total suite passing; TDD RED verified before implementation).
- **Compiled CLI Cold Start (`dist/cli.js`):** `--help` `171–203 ms`, `install --client all --dry-run --json` `293–330 ms`, `presets --json` `332–353 ms` (all `<= 500 ms` target).
- **Compiled E2E & Live Stdio MCP Proof:** Verified `dist/cli.js render --sidecar`, `.shotspec.json` replay, `--dark-light` `<picture>` output, `hero` (`1600×500`), live `StdioClientTransport` JSON-RPC (`5` tools, `< 3000` tokens, zero `anyOf`, `readOnlyHint: true` on `list_presets`, `PATH_CONTAINMENT_ERROR` rejection), live negative-path CLI error envelope + redacted `stderr` JSON log, and compiled `dist/index.js` ESM exports.
- **Canonical Check (`pnpm run check`):** `biome check .` (`66` files, `0` errors, `0` warnings), `tsc --noEmit` (`0` errors), `vitest run` (`79/79` passed across `10` files), `tsup` ESM + DTS build (`dist/cli.js`, `dist/index.js`).
- **Adversarial Review:** Passed Guard the Bar; resolved all 3 findings (lazy-loaded `shot-spec.js` in `src/cli.ts`, `isDistStale()` mtime check in `tests/e2e-integration.test.ts`, Windows-escaped `os.homedir()` leak assertions, and reordered E2E tests to prevent Vitest parallel boot-storm contention).

---

## Cycle 1 — Phase 3 Pre-Checkpoint Convergence Audit (Round 1 — 2026-12-16)

### Audit Result: Gaps Found (`1 CRITICAL`, `3 HIGH`, `1 LOW` parked)

1. **`CRITICAL` (`contradicts` `findings.md` §1–§2, `architecture/schemas.md` §2 & §5, `ADR-004`):** 2D fast-raster compositor (`src/renderer/pipeline.ts`) composites opaque `fgChromeRgba` on top of `resolvedSlots`, hiding or tinting user screenshots on all 12 bezels (verified with `#FF0000` PNG). Queued as **Convergence Slice C1**.
2. **`HIGH` (`contradicts` `architecture/schemas.md` §5.4 line 276):** `renderDarkLightPair()` (`src/renderer/readme-assets.ts`) leaves `frame.style` as `"macos-dark"` on both dark and light variants, producing byte-identical PNGs under default options. Queued as **Convergence Slice C2**.
3. **`HIGH` (`contradicts` `architecture/schemas.md` §5.4 line 273 & `architecture/contracts.md` §2):** `parseShotSpec()` and `readShotSpecSidecar()` classify `> 4096×4096` canvas schema violations as `VALIDATION_ERROR` (exit `2`) instead of `PIXEL_LIMIT_EXCEEDED` (exit `3`). Queued as **Convergence Slice C2**.
4. **`HIGH` (`partial`/`contradicts` `architecture/schemas.md` §5.4 line 271 & `pnpm run check` build/test race):** `src/mcp/handlers.ts`, `src/cli/render-command.ts`, and `src/cli/hero-command.ts` resolve `outputPath` after reading inputs and rendering (queued as **Convergence Slice C3**); `package.json` `check` runs `test` before `build`, causing `e2e-integration.test.ts` to rebuild `dist/` concurrently with `renderer.test.ts` (queued in **Convergence Slice C1**).
5. **`LOW` (Parked as `Backlog B-005` in `findings.md`):** Split `ShotgraftError` from `node:os` helper in `src/contracts/envelopes.ts` for zero-Node browser bundling when Cycle 2 Studio (`B-001`) begins.

---

## Cycle 1 — Phase 3, Convergence Slice C1: 2D Bezel Layering & SDF Corner Masking (2026-12-16)

### Implemented & Verified

- **SOPs:** [architecture/templates.md](file:///d:/Projects/shotgraft/architecture/templates.md), [architecture/renderer.md](file:///d:/Projects/shotgraft/architecture/renderer.md)
- **Code (5 files + `package.json`):** `src/templates/types.ts`, `src/templates/bezels-desktop.ts`, `src/templates/bezels-terminal-mobile.ts`, `src/templates/scene-builder.ts`, `src/renderer/pipeline.ts`, `package.json` (`check` ordered `check:fast && build && test` to eliminate parallel `tsup` contention).
- **Tests (`tests/renderer.test.ts`):** Added pixel-level verification across all 13 `FrameStyle` values (`#FF0000` interior unobscured, `split-diff` center divider on top, `phone-pro` Dynamic Island sensor cutout on top, and asymmetric `macos-dark` `bottomCornerRadius: 24` corner-pixel masking). TDD RED verified before implementation.
- **Canonical Check (`pnpm run check`):** `biome check .` (`66` files, `0` errors), `tsc --noEmit` (`0` errors), `tsup` ESM + DTS build clean, `vitest run` (`10/10` files, `80/80` passed in `7.85s`, including warm `1920×1080` 2D `<= 200 ms` and 3D `<= 500 ms`).
- **Adversarial Review (2 rounds):** Resolved Round 1 Spec finding (`Math.max(1, height - headerH)` clamp in `bezels-desktop.ts` and `bezels-terminal-mobile.ts` preventing content overflow on compact slots) and Standards finding (asymmetric `bottomCornerRadius` corner-pixel assertions in `tests/renderer.test.ts`); Round 2 interdiff returned zero surviving findings.

---

## Cycle 1 — Phase 3, Convergence Slice C2: Dark/Light Frame Pairing & `PIXEL_LIMIT_EXCEEDED` Exit-3 Alignment (2026-12-16)

### Implemented & Verified

- **SOPs:** [architecture/contracts.md](file:///d:/Projects/shotgraft/architecture/contracts.md), [architecture/renderer.md](file:///d:/Projects/shotgraft/architecture/renderer.md)
- **Code (4 files + `vitest.config.ts`):** `src/contracts/shot-spec.ts` (`getShotSpecErrorCode()`), `src/renderer/pipeline.ts` (`parseShotSpec()`), `src/security/atomic-fs.ts` (`readShotSpecSidecar()`), `src/renderer/readme-assets.ts` (`renderDarkLightPair()` pairing `macos-dark` / `macos-light`), `vitest.config.ts` (`fileParallelism: false` eliminating cross-file CPU contention).
- **Tests (`tests/renderer.test.ts`, `tests/security.test.ts`):** Verified `renderDarkLightPair()` emits distinct dark/light PNGs (`macos-dark` vs. `macos-light`) and `> 4096×4096` canvas schema violations throw `PIXEL_LIMIT_EXCEEDED` (exit `3`) in both `renderMockup()` and `readShotSpecSidecar()`. TDD RED verified before implementation.
- **Canonical Check (`pnpm run check`):** `biome check .` (`66` files, `0` errors), `tsc --noEmit` (`0` errors), `tsup` ESM + DTS build clean, `vitest run` (`10/10` files, `81/81` passed in `17.80s`).
- **Adversarial Review:** Fresh read-only reviewer (`b7ba4d49`) returned zero surviving Spec or Standards findings.

---

## Cycle 1 — Phase 3, Convergence Slice C3: Pre-Read Containment & Final Convergence Audit (2026-12-16)

### Implemented & Verified

- **SOPs:** [architecture/mcp.md](file:///d:/Projects/shotgraft/architecture/mcp.md), [architecture/cli.md](file:///d:/Projects/shotgraft/architecture/cli.md)
- **Code (3 files):** `src/mcp/handlers.ts` (`resolveOutputTargets` / `writeResolvedOutputTargets`, pre-resolved `plannedAssets` & `plannedHero` in `handleBeautifyReadme`, pre-read containment in `handleFrameScreenshot`, `handleCreateHeroBanner`, `handleComposeLayout`), `src/cli/render-command.ts` (pre-read `outRel`, derived sidecar/dark-light, and sidecar `iconPath` / `inputs[].path` containment), `src/cli/hero-command.ts` (pre-read `outRel` & derived sidecar containment).
- **Tests (`tests/mcp.test.ts`, `tests/cli-render.test.ts`):** Verified `PATH_CONTAINMENT_ERROR` (exit `3`) fires before any disk read (`missing.png` / `missing-icon.svg` / `missing-dir` / trailing-dot `bad.` `--dark-light` / `bad-inputs.shotspec.json`). TDD RED verified (`FILE_NOT_FOUND` exit `1`) before implementation.
- **Canonical Check (`pnpm run check`):** `biome check .` (`66` files, `0` errors), `tsc --noEmit` (`0` errors), `tsup` ESM + DTS build clean, `vitest run` (`10/10` files, `83/83` passed in `18.34s`).
- **Adversarial & Blind Reviews:** Fresh read-only adversarial reviewer (`d6b07632`) and blind security reviewer (`064d98d7`) both returned zero surviving findings.

### Pre-Checkpoint Convergence Audit (Round 2): `CONVERGED`

- **Audited:** `31` files in `src/`, `10` test files (`83` tests), `3` bundled OFL fonts + `OFL-1.1.txt` in `assets/fonts/`, and `skills/shotgraft/SKILL.md` (`94` lines) against `AGENTS.md`, `findings.md`, `architecture/schemas.md`, and `task_plan.md`.
- **Result:** `0 CRITICAL`, `0 HIGH`, `0 MEDIUM`, `0` unmapped/unrequested items (`C1`, `C2`, `C3` all `RESOLVED`; `8/8` `WHEN → THEN` requirements and `5/5` Hard Invariants verified; `B-005` remains parked `LOW` in `findings.md`).
- **Checkpoint Status:** Stopped at **Phase 3 Checkpoint** awaiting user sign-off before Phase 4.

---

## Cycle 1 — Phase 4, Audit 4A: Real Visual Finish Gate (2026-12-16)

### Gallery & Captures Inspected (`.tmp/phase4-audit/`)

- Generated `33` PNG renders + `3` contact sheets via compiled `dist/index.js` and `dist/cli.js` (`13` `FrameStyle` bezels, `dark-light` CLI pair, `7` backgrounds, `4` shadows, `3` 3D perspectives, `6` multi-slot/hero layouts) and visually inspected them via multimodal `read_file`.
- **Passing:** Satori `hero-banner` (`1600×500`) and `og-card` (`1200×630`) typography/badge/icon alignment; `dark-light` `macos-dark`/`macos-light` contrast; all `7` backgrounds and `128×128` tiled grain (zero visible tile seams); all `4` shadows (`none`–`dramatic`) on `archival-paper`; `cascade` 3-layer overlap; SVG portability (`0` dangerous tags, `0` `numOctaves > 9`, `0` external URLs excluding `xmlns="http://www.w3.org/2000/svg"`).

### Visual Defects Found (Queued for Audit 4C)

1. **`HIGH` — Screenshot `fit: "cover"` crops UI edges (`src/renderer/pipeline.ts`):** `sharp.resize(contentW, contentH, { fit: "cover" })` clips the top bar on `16:9` desktop frames (`macos-dark`, `browser-arc`, `vscode`, `split-diff`), crops mobile screenshots (`390×844`) inside `1600×900` `phone-pro`/`android-pixel` to a middle strip, and clips left/right UI columns in `side-by-side` and `bento-3col`.
2. **`HIGH` — `composeMockup` renders blank slots for `ansiText` (`src/renderer/pipeline.ts` / `bento-2col.png`, `bento-3col.png`):** When `composeMockup` mixes `ansiText` slots with default `macos-dark` frame style, desktop bezels ignore `ansiText` and render empty dark panels.
3. **`MEDIUM` — `3D` Homography downscales foreground to `512px` before warping (`src/renderer/pipeline.ts` / `perspective/*.png`):** `warpW = Math.min(outWidth, 512)` followed by 3x upscale back to `1600×900` makes dense UI text noticeably blurry in `tilt-left`, `tilt-right`, and `isometric-float`.
4. **`LOW` (Non-blocking font coverage note) — Missing emoji glyph (`⚡`) in `mono-regular.ttf` (`Source Code Pro`):** `✓` renders cleanly, while `⚡` renders as a tofu box in `terminal-ghostty`/`terminal-macos`.

---

## Cycle 1 — Phase 4, Audit 4B: Outward-Facing Payload, Copy & CLI/MCP Ergonomics (2026-12-16)

### Audited Surfaces

- **CLI `--help` & Human Output (`node dist/cli.js`):** All `6` help screens (`--help`, `render`, `hero`, `presets`, `mcp`, `install`), `presets --category shadow`, `install --client all --dry-run`, and `render` human summary (`Rendered ... (1600x900, 195.65 ms)`) match `architecture/cli.md` and `skills/shotgraft/SKILL.md` with zero leaked stack traces or spec jargon.
- **CLI `--json` & 5-State Envelopes:** Verified `0` (`presets --json`), `1` (`FILE_NOT_FOUND`), `2` (`VALIDATION_ERROR` on invalid `--frame` and `--server-name __proto__`), and `3` (`PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`), with clean `stderr` JSON logs and zero `os.homedir()` or secret leakage.
- **Live Compiled MCP (`node dist/cli.js mcp`):** `tools/list` returned `5` tools, `1,826` estimated tokens (`< 3,000`), `hasAnyOf: false`, `readOnlyHint: true` on `list_presets`, `badProps: []`, `hasProseEnumInToolDesc: false`. `beautify_readme` returned valid GitHub `<picture>` Markdown and `frame_screenshot` rejected `../escape.png` with `PATH_CONTAINMENT_ERROR`.

### Copy & Metadata Findings (Queued for Audit 4C)

1. **`LOW` — `skills/shotgraft/SKILL.md` YAML frontmatter leading blank line:** Line 2 has a blank line between `---` and `name: shotgraft`; remove it for strict YAML frontmatter parsers.
2. **`LOW` — `package.json` publish metadata & repo `README.md`:** `package.json` lacks `keywords` (and `repository`), and no root `README.md` exists yet (can be added cleanly before npm publish or in Audit 4C / Phase 5).

---

## Cycle 1 — Phase 4, Audit 4C & Phase 4 Checkpoint (2026-12-16)

### Remediations Implemented & Verified

- **SOPs Updated:** [architecture/templates.md](file:///d:/Projects/shotgraft/architecture/templates.md), [architecture/renderer.md](file:///d:/Projects/shotgraft/architecture/renderer.md), [architecture/engine.md](file:///d:/Projects/shotgraft/architecture/engine.md) (including bounded `128×128` grain-tile cache in `getGrainTileRgba`, `MAX_GRAIN_CACHE_ENTRIES = 32`, FIFO eviction).
- **Code (5 files) & Metadata:**
  - `src/templates/scene-builder.ts`, `src/templates/bezels-desktop.ts`, `src/templates/bezels-terminal-mobile.ts`, `src/renderer/pipeline.ts`: Aspect-preserving bezel fitting (`fitSlotRectToImage` + zero-crop `fit: "fill"`), `ansiText` auto-terminal fallback (`terminal-ghostty`) in `composeMockup` when paired with non-terminal frames, and bounded `128×128` RGBA grain-tile caching (`sharp` `{ tile: true }`).
  - `src/engine/homography.ts` & `src/renderer/pipeline.ts`: Optimized 2x-supersampled Lanczos-3 homography kernel (`warpW = Math.min(outWidth, 560)`, precomputed kernel weights + fast interior path).
  - `package.json`: Added npm `keywords` metadata (`skills/shotgraft/SKILL.md` keeps Biome-enforced Markdown break formatting).
- **Visual Finish Gate (`.tmp/phase4-audit/generate.mjs`):** `ok: true`, `bezelsGenerated: 13`, `backgroundsGenerated: 7`, `shadowsGenerated: 4`, `perspectivesGenerated: 3`, `layoutsGenerated: 6`, `cliDarkLightOk: true`, `svgAuditFailures: []`; multimodal `read_file` confirmed clean seamless grain in `backgrounds/auto-mesh.png` and crisp 3D warp edges/text in `perspective/tilt-left.png`.
- **Adversarial Review:** Fresh read-only reviewer (`88470743-af92-42ba-bb67-e18d948d909f`) on `.tmp/review-4c.patch` returned `0` surviving Spec, Standards, or Guard-the-Bar findings.
- **Canonical Check (`Local Checks: PASS`):** `biome check .` (`66` files, `0` errors), `tsc --noEmit` (`0` errors), `tsup` ESM + DTS build clean, `vitest run` (`10/10` files, `85/85` passed in `22.36s`, including warm `1920×1080` 2D `<= 200 ms` and 3D `<= 500 ms`).
- **Checkpoint Status:** Stopped at **Phase 4 Checkpoint** awaiting user sign-off before Phase 5.

---

## Cycle 1 — Phase 5 Entry: Expanded Gate 2 & Release Plan (2026-12-16)

- **Skills & References Loaded:** `references/caching-and-scaling.md`, `references/skills-and-safety.md` (Deploy Rule), `references/review-and-quality.md`, `requesting-code-review`, and `verification-before-completion`.
- **Tooling Grounded:** `gitleaks`, `gh`, `npm`, `pnpm`, and sibling `d:\Projects\apigraft\dist\cli.js` available; `.github/workflows/`, root `README.md`, and `git remote` not yet present (scheduled for Stage 5A/5C).
- **Halt Status:** Expanded Phase 5 (Stages 5A, 5B, 5C) in [task_plan.md](file:///d:/Projects/shotgraft/task_plan.md) and updated [AGENTS.md](file:///d:/Projects/shotgraft/AGENTS.md); stopped awaiting user confirmation to execute **Gate 2 Verification & Security Audit**.

---

## Cycle 1 — Phase 5, Stage 5A: Release Infrastructure, Package Hygiene & Operations Runbook (2026-12-16)

### Implemented & Verified

- **CI Workflow (`.github/workflows/ci.yml`):** Configured `permissions: contents: read`, `pull_request` + `push` (`main`) triggers, concurrency cancellation on PRs, and 40-char commit-SHA-pinned Actions (`actions/checkout@11d5960a326750d5838078e36cf38b85af677262`, `pnpm/action-setup@b906affcce14559ad1aafd4ab0e942779e9f58b1` with `version: "11.5.1"`, `actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020` with `node-version: "22"`, `gitleaks/gitleaks-action@ff98106e4c7b2bc287b24eaf42907196329070c7` with `GITHUB_TOKEN`, `GITLEAKS_ENABLE_COMMENTS: "false"`, `GITLEAKS_ENABLE_UPLOAD_ARTIFACT: "false"`), executing `pnpm install --frozen-lockfile`, `pnpm run check`, and `pnpm audit --prod`.
- **Package `README.md` & Tarball Hygiene (`npm pack --dry-run`):** Authored public-facing `README.md` covering installation, CLI reference & exit codes, programmatic library API, 8-client MCP setup, 5 MCP tools, built-in presets, and offline/path-containment/bounds guarantees with zero internal planning jargon. `npm pack --dry-run` verified `37` packaged files (`README.md`, `assets/fonts/*`, `dist/*`, `package.json`, `skills/shotgraft/SKILL.md`; `550.5 kB` packed / `1.4 MB` unpacked) with zero `.env*`, `.tmp/`, `tests/`, `src/`, `architecture/`, `.agents/`, `.github/`, or secrets.
- **Operations Runbook (`architecture/maintenance.md`):** Documented canonical `pnpm run check` + CI parity, `stderr` pre-redacted JSON logging & `.bak` recovery, `gitleaks` / `pnpm audit` / credential rotation procedures, Gate 2 pre-release checklist, post-publish rollback (`npm dist-tag`, `npm deprecate`, `0.1.0` 72-hour `npm unpublish` / patch release, numeric vs-baseline criteria), and 12-layer Deferred revisit triggers synced 1:1 with `findings.md`.
- **Adversarial Review (`b22ace32-4b5c-4430-937e-822117805870`):** Fresh read-only review on `.tmp/review-5a.patch` returned `0` Spec findings, `0` Standards findings, and `0` Guard-the-Bar loosenings.
- **Status:** `Local Checks: PASS` (`biome check .` `68` files, `tsc --noEmit`, `tsup`, `vitest run` `10/10` files / `85/85` tests); `Target Acceptance: NOT PERFORMED (scheduled for Stage 5B/5C after Gate 2)`.

---

## Cycle 1 — Phase 5, Stage 5B: Gate 2 Verification & Security Audit (2026-12-16)

### Local Verification & Security Audit Results (`Local Checks: PASS`)

- **Canonical Check (`pnpm run check`):** `biome check .` (`68` files, `0` errors), `tsc --noEmit` (`0` errors), `tsup` ESM + DTS build (`dist/index.js`, `dist/cli.js`), `vitest run` (`10/10` files, `87/87` tests in `22.89s`).
- **Guard-the-Bar & Protected Configs:** `git grep` confirmed `0` `@ts-ignore`, `@ts-expect-error`, `eslint-disable`, `.skip(`, `.only(`, `TODO`, `FIXME`, and `0` empty `catch` blocks (`5` `biome-ignore lint/suspicious/noControlCharactersInRegex` annotations all carry explicit inline justifications). `tsconfig.json`, `biome.json`, `tsup.config.ts` untouched since Phase 2 (`598d7f76`); `vitest.config.ts` only has approved Slice C2 edit (`3249bd4f`).
- **Secret Scan (`gitleaks`):** Initial scan flagged 2 false-positive `generic-api-key` hits on synthetic redaction test data (`tests/contracts.test.ts:270,301` in historical commit `f26606dd0a9e0810f0d4dcd074ca72f8c612f317`). Per user approval, logged `ADR-007` in [architecture/decisions.md](file:///d:/Projects/shotgraft/architecture/decisions.md), added `.gitleaksignore` for those 2 exact historical fingerprints, and refactored `tests/contracts.test.ts` to construct the fixture dynamically. Re-ran `gitleaks detect --source . --verbose` (`18` commits, `0` leaks, exit `0`) and `gitleaks detect --no-git --source . --verbose` (`0` leaks, exit `0`).
- **Dependency Audit:** `pnpm audit --prod` (`0` vulnerabilities, exit `0`) and `pnpm audit --audit-level=moderate` (`0` vulnerabilities, exit `0`).
- **Live MCP Grader (`node d:\Projects\apigraft\dist\cli.js grade --stdio node --stdio-arg dist/cli.js --stdio-arg mcp --min-score 100 --format json`):** `score: 100`, `letterGrade: "A+"`, `toolCount: 5`, `estimatedTokens: 1776`, `passedMinScore: true`, `findings: []`.
- **Compiled CLI Positive & Live Negative-Path Smoke (`dist/cli.js`):**
  - `presets --json` (exit `0`, `{ canvas: 6, frame: 13, background: 7, perspective: 4, shadow: 4 }`), `render --dark-light --sidecar --json` (exit `0`, `-dark.png`, `-light.png`, `.shotspec.json`), `hero --title "Gate 2 Smoke" --sidecar --json` (exit `0`, `1600×500` PNG + `.shotspec.json`), `install --client all --dry-run --json` (exit `0`, `8` clients, `allDryRun: true`).
  - Live negative-path observability: `render ../escape.png --json` → exit `3` (`PATH_CONTAINMENT_ERROR` envelope + `stderr` JSON log, `leakedHome: false`); `render https://example.com/a.png --json` → exit `3` (`EXTERNAL_RESOURCE_BLOCKED` envelope + `stderr` JSON log, `leakedHome: false`); `render .tmp/gate2-smoke/does-not-exist.png --json` → exit `1` (`FILE_NOT_FOUND` envelope + `stderr` JSON log, `leakedHome: false`).
- **Packed Tarball & Extracted Runtime (`npm pack`):** `37` files (`550.7 kB` packed / `1.4 MB` unpacked), zero `.env*`, `.gitleaksignore`, `.tmp/`, `tests/`, `src/`, `architecture/`, `.agents/`, or `.github/`. Extracted `package/dist/cli.js` passed `presets --json` (exit `0`) and `hero --title "Tarball Smoke"` (`1600×500`, exit `0`); `.tmp/gate2-smoke/` and `.tmp/gate2-pack/` removed after verification.
- **Pre-Gate 2 Reviews & Remediations (`4` `src/` files + SOPs):**
  - Adversarial Reviewer (`68993aba-9d6f-4860-865a-2c24ffa6a25a`) and Blind Security/CI Reviewer (`83be03e9-e4ea-4451-9a79-5e1c9781ed64`) identified 4 actionable fixes, all resolved with TDD RED → GREEN regression tests:
    1. `src/security/input-guard.ts`: closed SMIL `attributeName` `>`-in-quoted-attribute bypass and non-hex CSS backslash escape `@im\port` bypass.
    2. `src/contracts/envelopes.ts`: added query-string secret redaction (`token`, `api_key`, `apikey`, `secret`, `password`, `access_token`) in `redactSensitiveText()`, and aligned `SHOTGRAFT_LOG_LEVEL` default (`warn`) in `architecture/maintenance.md` and `.env.example`.
    3. `src/install/config-patcher.ts`: shared `parseTomlKeyPath` in `hasConflictingTomlKey()` to catch quoted TOML key collisions.
    4. `src/mcp/handlers.ts`: canonicalized `workspaceRoot` via `fs.realpathSync` in `toPosixRelative()` for symlinked workspaces.
  - Note: `skills/shotgraft/SKILL.md` retains the single blank line after `---` because Biome's Markdown formatter (`biome check .`) treats `---` as a thematic break and enforces that newline.
  - 1-Round Interdiff Reviewer (`482782e6-17bd-4f1f-bdc7-ed4043e9cda2`) on `.tmp/review-5b.patch` + `.gitleaksignore` + `ADR-007` returned `0` Spec findings and `0` Standards / Guard-the-Bar findings.

### Gate 2 Production Readiness Matrix (`Local Checks` vs. `Target Acceptance`)

| Gate 2 Requirement                                          | `Local Checks`   | `Target Acceptance`                          | Notes / Evidence                                                                                                                   |
| ----------------------------------------------------------- | ---------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Canonical `check` & Guard the Bar                           | `PASS`           | `NOT PERFORMED (CI remote not yet pushed)`   | `biome` (68 files), `tsc`, `tsup`, `vitest` (87/87) green; `.github/workflows/ci.yml` parity ready                                 |
| Secret Scan (`gitleaks`) & `.env.example`                   | `PASS`           | `NOT PERFORMED (CI remote not yet pushed)`   | `0` leaks in `git` + `--no-git` with `ADR-007` `.gitleaksignore`                                                                   |
| Auth / OAuth / Session / RLS / Projection                   | `N/A`            | `N/A`                                        | Local offline CLI/MCP/library; zero user accounts, OAuth, or multi-tenant DB (`findings.md` §3 Layer 4 & 8)                        |
| Server Pricing / Webhooks / HTTP Perimeter / Rate Limit     | `N/A`            | `N/A`                                        | Zero HTTP server, billing, or webhooks in Cycle 1 (`findings.md` §3 Layer 9 & 11)                                                  |
| Preview/Branch Crons & Runtime AI Guardrails                | `N/A`            | `N/A`                                        | Zero scheduled crons or runtime LLM calls (`shotgraft` is deterministic local rendering)                                           |
| DB Migrations (Expand-and-Contract) & Backups               | `N/A`            | `N/A`                                        | Local workspace files only; `.bak` backup + atomic temp-file rename verified (`tests/installer.test.ts`, `tests/security.test.ts`) |
| Dependency Security Audit                                   | `PASS`           | `NOT PERFORMED (CI remote not yet pushed)`   | `pnpm audit --prod` & `--audit-level=moderate`: `0` vulnerabilities                                                                |
| Live Negative-Path Observability (`stdout` + `stderr` JSON) | `PASS`           | `VERIFIED` (local compiled binary)           | Compiled `dist/cli.js` negative paths emit redacted `CliJsonEnvelope` + `stderr` JSON log with `0` `os.homedir()` leaks            |
| Health Probes (`/healthz/*`) & Rollback Runbook             | `PASS` (runbook) | `N/A` (probes)                               | No HTTP daemon in Cycle 1; npm `dist-tag` / `deprecate` / patch rollback & numeric thresholds in `architecture/maintenance.md`     |
| Cost Caps & Durable Commercial Storage                      | `N/A`            | `N/A`                                        | Zero cloud compute or hosted storage in Cycle 1 (`findings.md` §3 Layer 6)                                                         |
| Runtime-Matched Smoke & `apigraft grade`                    | `PASS`           | `VERIFIED` (local compiled + tarball)        | `dist/cli.js` + extracted `npm pack` binary + `apigraft grade` (`100/100 A+`, `1,776` tokens)                                      |
| Physical GUI/Hardware Co-Pilot Live Verification            | `N/A`            | `N/A`                                        | Headless CLI/stdio MCP/library runtime (`findings.md` §2); zero mic/hotkey/overlay hardware boundaries                             |
| Adversarial & Blind Pre-Gate 2 Review                       | `PASS`           | `VERIFIED`                                   | `68993aba`, `83be03e9`, and interdiff `482782e6` (`0` surviving findings)                                                          |
| Deploy Rule Prerequisites (`git status` clean)              | `PASS`           | `NOT PERFORMED (awaiting Stage 5C approval)` | Committed code only; awaiting user sign-off for `git push` / `npm publish`                                                         |

---

## Cycle 1 — Phase 5, Stage 5C: Release Execution & Handoff (2026-12-16)

### Release & CI Verification

- **GitHub Repository:** `https://github.com/zeedan27/shotgraft` (public, `origin/main` at `6cd8dd2890daf3588dbe05b0e0a6ad1f6326c678`).
- **GitHub Actions CI (Run [`49852317768`](https://github.com/zeedan27/shotgraft/actions/runs/49852317768)):** `conclusion: "success"` across both jobs:
  - `Check & Dependency Audit` (`pnpm run check` + `pnpm audit --prod`): `success` (`28s`).
  - `Secret Scan` (`gitleaks/gitleaks-action`): `success` (`5s`).
- **First-Push CI Self-Anneal (`49851794222` → `6cd8dd2`):**
  - `tests/e2e-integration.test.ts` previously used a static `import("../dist/index.js")`, causing `tsc --noEmit` inside `pnpm run check:fast` to fail on a fresh CI checkout before `pnpm run build` ran. Replaced with `pathToFileURL(path.join(REPO_ROOT, "dist", "index.js")).href` + `import type * as ShotgraftApi from "../src/index.js"` and verified locally with `dist/` deleted (`pnpm run check:fast` + `pnpm run check`, `10/10` files, `87/87` tests).
  - `gitleaks/gitleaks-action` failed on the initial repo-creation push because the root commit had no parent (`<root>^..HEAD`); the subsequent push (`6cd8dd2`) on top of `435c4a7` resolved the git log range and passed.
- **npm Publish:** `NOT PERFORMED (deferred — npm CLI not logged in / ENEEDAUTH; user approved skipping for now)`. Ready to run `npm publish --access public` after `npm login`.

### Updated Target Acceptance Summary

| Gate 2 Requirement                           | `Local Checks` | `Target Acceptance`                                   |
| -------------------------------------------- | -------------- | ----------------------------------------------------- |
| Canonical `check` & Guard the Bar            | `PASS`         | `VERIFIED` (GitHub Actions run `49852317768`)         |
| Secret Scan (`gitleaks`) & `.env.example`    | `PASS`         | `VERIFIED` (GitHub Actions run `49852317768`)         |
| Dependency Security Audit (`pnpm audit`)     | `PASS`         | `VERIFIED` (`pnpm audit --prod` in run `49852317768`) |
| GitHub Release (`zeedan27/shotgraft` `main`) | `PASS`         | `VERIFIED` (`https://github.com/zeedan27/shotgraft`)  |
| npm Registry Publish (`shotgraft@0.1.0`)     | `PASS` (pack)  | `NOT PERFORMED (deferred — npm CLI not logged in)`    |

---

## Cycle 1 — Track B (Fast-Path Anneal): Native-Resolution 3D Perspective Warp (2026-12-26)

- **Symptom:** Tilted 3D mockups (`tilt-left`, `tilt-right`, `isometric-float`) blurred fine UI text and `2px`/`4px` borders when used from downstream projects (`SkillVerify`).
- **Root Cause:** `src/renderer/pipeline.ts` clamped foreground rasterization to `warpW = Math.min(outWidth, 560)` before `warpHomography` and upscaled nearly `3×` back to `1600×900` to stay under the `500 ms` CPU budget; `src/engine/homography.ts` ran per-pixel LUT normalization and premultiplied-alpha math even on fully opaque interior pixels (`~2,983 ms` at `1600×900`).
- **Fix & Seam Regression Tests:**
  - `src/engine/homography.ts`: Added `kernel?: "lanczos3" | "lanczos2"` (default `"lanczos3"`), precomputed normalized `1024`-bin weight tables, incremental scanline homography, and an `O(w * h)` 2D prefix-sum opaque-neighborhood mask (computed only when `supersample === 1`) dispatching fully opaque interior footprints to an unrolled alpha-free fast path.
  - `src/renderer/pipeline.ts`: Raised `warpW` to `Math.min(outWidth, 1600)`, wired the hybrid `sharp` transparent foreground path (`isHybridSlotPath`) for 3D renders `<= 1600px`, switched to `{ supersample: 1, kernel: "lanczos2" }` for `warpW >= 1000`, and skipped post-warp resizing when `warped.width === outWidth && warped.height === outHeight`.
  - Regression tests added in `tests/renderer.test.ts` (crisp `2px` black horizontal/vertical lines under `tilt-left` at `1600×900`, `minLum <= 35`) and `tests/engine.test.ts` (`lanczos2` + `supersample: 1` edge sharpness).
  - Updated SOPs: [architecture/engine.md](file:///d:/Projects/shotgraft/architecture/engine.md), [architecture/renderer.md](file:///d:/Projects/shotgraft/architecture/renderer.md).
- **Verification:** `pnpm run check` passed (`biome check .` `68` files, `tsc --noEmit`, `tsup`, `vitest run` `10/10` files, `89/89` tests); visual inspection of synthetic Neo-Brutalist `1600×900` `tilt-left` capture confirmed crisp `2px` borders and `14px` mono text (`~358 ms` warm 3D, `~120 ms` warm 2D); adversarial reviewer (`2f009699`) findings (1 `HIGH` dead 3D hybrid branch, 1 `MEDIUM` integral-image allocation on `supersample: 2`, 2 `LOW`) all fixed and re-verified.
- **Release & CI:** Committed as `e087c14` on `main` and verified green on GitHub Actions CI run [`51958641395`](https://github.com/zeedan27/shotgraft/actions/runs/51958641395) (`Check & Dependency Audit` `43s`, `Secret Scan` `7s`).
