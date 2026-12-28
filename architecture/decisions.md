# shotgraft — Architecture Decision Records (ADR Log)

## ADR-001: Clean Library Export First (`renderMockup`)

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** `shotgraft` must support programmatic embedding (e.g., future `apigraft` integration) alongside CLI, MCP, and Cycle 2 Visual Studio surfaces without coupling them.
- **Decision:** Export a clean, Zod-validated programmatic core (`renderMockup`, `composeMockup`, `renderHeroBanner`, `extractOklchPalette`, `warpHomography`, `buildSceneSvg`, `listPresets`) from `src/index.ts` as the primary module boundary; implement CLI, MCP server, and future Studio server strictly as thin wrappers around it.
- **Consequences:** Zero circular coupling between UI/transport layers and rendering logic; effortless embedding in external Node/TS tools.

## ADR-002: Pure TypeScript 2x-Supersampled Lanczos-3 Homography Warp

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** `sharp` only supports 2D `affine()` transforms (no 4-point projective homography), and naive JS bilinear inverse-mapping causes jagged, shimmering text on tilted UI screenshots.
- **Decision:** Implement 4-point projective homography (`tilt-left`, `tilt-right`, `isometric-float`, and validated custom convex quads) in pure TypeScript using 2x supersampling with Lanczos-3 inverse resampling on raw RGBA buffers, avoiding native/WASM binary packaging overhead.
- **Consequences:** Crisp, anti-aliased text on tilted 3D mockups, identical behavior in Node and Cycle 2 Web Workers, and zero cross-platform WASM toolchain complexity.

## ADR-003: `resvg` Grain Guard (`numOctaves <= 9` + Deterministic Seed)

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** `@resvg/resvg-js` panics with an integer overflow when rendering SVG `<feTurbulence>` filters with `numOctaves >= 22`.
- **Decision:** Enforce `numOctaves` as an integer in `1..9` at the `ShotSpec` Zod schema boundary and clamp `Math.min(9, Math.max(1, ...))` inside the SVG template generator, paired with a deterministic default `seed = 42`.
- **Consequences:** Deterministic, crash-free film-grain and risograph noise overlays across all inputs.

## ADR-004: Seeded OKLCH K-Means++ Palette & Clean-Room SVG Bezels

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** `sharp.stats().dominant` returns only a single histogram color (insufficient for multi-stop cosmic/mesh gradients), and redistributing proprietary Apple/vendor hardware artwork carries IP/licensing risk.
- **Decision:** Extract 2–4 dominant colors via deterministic seeded `k-means++` clustering in perceptual OKLCH space, and author 12 minimal clean-room custom SVG device bezels (`macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `terminal-ghostty`, `terminal-macos`, `vscode`, `split-diff`, `phone-pro`, `android-pixel`, `tablet`).
- **Consequences:** Rich, perceptually balanced auto-matched gradients, deterministic output, and zero third-party hardware asset licensing issues.

## ADR-005: Hand-Written SVG Templates Over Satori + Bundled OFL Fonts

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** Satori adds layout overhead for complex shadows, mesh gradients, and SVG filters, and relying on host OS system fonts breaks cross-OS determinism and slows `resvg` startup.
- **Decision:** Use hand-written SVG templates (`buildSceneSvg`) for all device frames, gradients, borders, grain filters, browser URL pills, ANSI terminal grids, and multi-layer drop shadows; bundle 2 permissive SIL OFL `.ttf` fonts (UI sans + monospace) with `loadSystemFonts: false` in `@resvg/resvg-js`; restrict `satori` strictly to optional multi-line flexbox typography/Bento header overlays.
- **Consequences:** Sub-200ms Node 2D rendering, pixel-consistent cross-OS output, and clean browser/Node SVG sharing.
- **Bundled Font Provenance (`assets/fonts/`):**
  - `sans-regular.ttf` (`309,828` bytes, SIL OFL-1.1) — extracted from `inter-font@3.19.0` (`package/ttf/Inter-Regular.ttf`)
  - `sans-semibold.ttf` (`315,756` bytes, SIL OFL-1.1) — extracted from `inter-font@3.19.0` (`package/ttf/Inter-SemiBold.ttf`)
  - `mono-regular.ttf` (`210,312` bytes, SIL OFL-1.1) — extracted from `source-code-pro@2.42.0` (`package/TTF/SourceCodePro-Regular.ttf`)
  - License text stored in `assets/fonts/OFL-1.1.txt`.

## ADR-006: Cycle 1 Headless Single-Package Scope & Browser-Portable Scene SVG

- **Status:** Accepted (Locked in Subphase 1A)
- **Context:** Building both the headless rendering engine/CLI/MCP and a full React Visual Web Studio (`shotgraft studio`) in Cycle 1 risks scope bloat before the core `ShotSpec` renderer is proven.
- **Decision:** Ship Cycle 1 as a single `shotgraft` ESM package mirroring `apigraft`'s toolchain (`pnpm`, TypeScript 5.x, Node `>= 22.13.0`, Zod v4, Biome, Vitest, `tsup`, Commander, `@modelcontextprotocol/sdk`, 8-client `install`) and defer the Visual Web Studio (`shotgraft studio` + static Vercel/GitHub Pages app) to Cycle 2 (`Backlog B-001`), while ensuring `buildSceneSvg` emits browser-portable SVG strings ready for Cycle 2 reuse.
- **Consequences:** Focused Cycle 1 delivery with zero UI rework in Cycle 2.

## ADR-007: Accepted Gitleaks Fingerprint Waiver for Historical Synthetic Test Fixture

- **Status:** Accepted (User-approved 2026-12-16 during Phase 5 Stage 5B Gate 2)
- **Owner:** `zeedan27`
- **Expiry / Revisit Trigger:** Permanent for historical commit `f26606dd0a9e0810f0d4dcd074ca72f8c612f317` unless git history is intentionally rewritten; working-tree test fixture refactored to dynamic concatenation so no new commits trigger `gitleaks`.
- **Context:** `gitleaks detect --source . --verbose` flagged 2 `generic-api-key` findings on synthetic redaction test data (`sk-1234567890abcdef1234`) committed in `f26606dd0a9e0810f0d4dcd074ca72f8c612f317` (`tests/contracts.test.ts:270` and `:301`).
- **Decision:** Suppress only those 2 exact historical commit fingerprints in `.gitleaksignore` and refactor `tests/contracts.test.ts` to construct the synthetic test token dynamically.
- **Fingerprints:**
  - `f26606dd0a9e0810f0d4dcd074ca72f8c612f317:tests/contracts.test.ts:generic-api-key:270`
  - `f26606dd0a9e0810f0d4dcd074ca72f8c612f317:tests/contracts.test.ts:generic-api-key:301`

## ADR-008: Local-First Studio Reusing the Node Engine

- **Status:** Accepted (2026-12-28, Cycle 2 Phase 1A Checkpoint)
- **Context:** ADR-006 expected the Studio to reuse `buildSceneSvg` in the browser. A trial browser bundle fails on Node imports, and the scene SVG does not include 3D perspective, so it cannot match the CLI's PNG output by itself.
- **Decision:** Ship a loopback-only server that previews and exports through the existing library functions. Move the hosted Studio and the browser-safe engine split (`B-005`) to a later cycle.
- **Alternatives:** An in-browser renderer now (second render path and parity tests); hosted only (no install, but output may differ from the CLI).
- **Consequences:** Exact CLI parity with one render path. Users need Node to run the Studio.
