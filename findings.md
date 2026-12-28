# shotgraft — Findings, Constraints & Layer Decisions

## 1. Vision, Personas, Origin & Market Gaps

### North Star

An open-source, standalone **"Shots.so for AI Agents & Developers"** — a deterministic local mockup rendering engine, programmatic library, MCP server, CLI, and Agent `SKILL.md` built around `ShotSpec` v1.0 to turn raw screenshots and CLI output into studio-grade GitHub README visuals, hero banners, and launch assets.

### Target Personas

1. **AI Coding Agents** (Claude Code, Codex, Cursor, VS Code, Gemini CLI, Windsurf, Cline): Call `shotgraft mcp` and follow `skills/shotgraft/SKILL.md` to generate dark/light framed README assets, hero banners, Bento grids, and terminal cards without launching a browser.
2. **Open-Source & Product Developers**: Embed `renderMockup` programmatically in Node/TypeScript tools or run `npx shotgraft render` / `hero` locally to turn raw UI captures and CLI outputs into studio-grade assets + `.shotspec.json` sidecars.
3. **CI/CD Pipelines (GitHub Actions)**: Batch-regenerate `.shotspec.json` sidecars deterministically whenever Playwright refreshes raw app screenshots, and verify MCP quality via `apigraft grade --stdio`.

### Origin & Sibling Relationship (`zeedan27/apigraft`)

- `apigraft` is a deterministic HTTP/SSR/codebase-to-SDK & OpenAPI compiler built around `GraftSpec`.
- Shots.so has no backend rendering endpoints (renders client-side on `<canvas>` / WebGL); forcing headless Playwright UI-clicking macros into `apigraft` would pollute its compile targets (`openapi.yaml`, `sdk-py`, MV3 `sdk-ts`) and couple to fragile third-party selectors.
- **Breakthrough:** Build `shotgraft` as a standalone sibling repository with its own deterministic `ShotSpec` v1.0 scene schema that renders locally in `< 200 ms` for AI agents and exposes a browser-portable `svgString` scene builder (`buildSceneSvg`) for Cycle 2's Visual Web Studio. `shotgraft` can generate framed hero banners and terminal cards for `apigraft`'s README, while `apigraft grade --stdio` certifies `shotgraft`'s MCP server.

### Competitor Landscape & Market Gaps Filled

| Reference                                   | Strengths                                                                  | Blind Spots / Gaps `shotgraft` Fills                                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shots.so** (Closed Web App)               | Cosmic/magic backgrounds, 2D/3D device frames, noise/grain VFX, instant UX | Closed-source, browser Canvas only, no CLI, no API, no MCP server, manual drag-and-drop                                                               |
| **dotnetdreamer/open-screenshot-generator** | Open-source Canva-style editor, web UI, desktop, CLI, MCP                  | Built for mobile App Store / Play Store vertical slides; heavy Next.js/Tauri footprint; lacks GitHub README hero banners, terminal cards, Bento grids |
| **AppSolves/appscreen-mcp**                 | Hosted GH Pages + 2D/3D phone models + MCP                                 | Mobile app-store focused; browser Canvas/Three.js rather than fast pure-Node SVG/Sharp compositor; skips desktop/CLI/README layouts                   |
| **Tracekit-Dev/openshots**                  | Offline CleanShot alternative, `.openshots` files, CLI `--preset`          | No MCP server, no Agent `SKILL.md`, requires Rust/Tauri desktop install instead of `npx` / web studio                                                 |
| **Mockuuups / AppScreen Pro**               | Cloud MCP endpoints, large template catalogs                               | Paid credits / Pro account required, requires internet & uploading local screenshots to external servers                                              |

---

## 2. Locked Engineering Constraints, Non-Goals & Measurable Thresholds

### Five Mandatory Engineering Constraints (User-Locked)

1. **Clean Library Export First:** Structure `shotgraft` as a core programmatic API (`renderMockup(imageBuffer, shotSpec)`) validated by a Zod `ShotSpec` v1.0, with the CLI, MCP server, and future Studio as thin wrappers around it. Guarantees clean future integration with `apigraft` without coupling them now.
2. **Perspective Warp Quality:** `sharp` only supports 2D `affine()` transforms (no 4-point projective homography), and naive JS bilinear inverse-mapping produces jagged, shimmering text on tilted UI screenshots. Implemented via a **pure TypeScript 2x-supersampled Lanczos-3 inverse projective homography kernel** on raw RGBA buffers (runs identically in Node and Web Workers with zero native/WASM binary packaging friction).
3. **`resvg` Grain Guard:** When using `@resvg/resvg-js` with SVG `feTurbulence` for noise/grain overlays, **clamp `numOctaves <= 9`** at both the Zod schema boundary (`1..9`) and SVG template generator, with deterministic `seed = 42` (values `>= 22` trigger an integer overflow panic in `resvg`).
4. **OKLCH Multi-Stop Palette & Clean-Room Bezels:** Extract 2–4 dominant colors via **deterministic seeded `k-means++` clustering in perceptual OKLCH space** (`sharp.stats().dominant` only returns a single histogram color), and author **12 minimal custom clean-room SVG device bezels** rather than redistributing proprietary Apple/vendor hardware artwork.
5. **Hand-Written SVG Templates Over Satori for Mockups:** Use hand-written SVG templates (`buildSceneSvg`) with bundled SIL OFL `.ttf` fonts (`loadSystemFonts: false` in `@resvg/resvg-js` for cross-OS pixel determinism and fast startup) for all device frames, mesh/radial gradients, grain filters, borders, and multi-layer drop shadows; restrict `satori` strictly to optional multi-line flexbox typography/Bento header overlays (keeping pure screenshot frames, browser URL pills, and ANSI terminal grids 100% Satori-free SVG).

### Explicit Non-Goals & Policy Refusals (Cycle 1)

- **Zero Outbound Network I/O:** Never fetches `http://` or `https://` URLs in library, CLI, or MCP tools (`EXTERNAL_RESOURCE_BLOCKED`, exit code `3`). `frame.url` is purely display text rendered inside browser-bar bezels.
- **Zero Browser / WebGL Runtime Dependency:** Never spawns Chromium/Playwright or headless WebGL.
- **Zero Telemetry:** No analytics, phone-home beacons, or external asset uploads.
- **No Proprietary Hardware Artwork:** Never embeds copyrighted vendor device bitmaps or SVGs.
- **Visual Web Studio Deferred to Cycle 2 (`Backlog B-001`):** Cycle 1 ships the headless core + browser-portable `svgString` scene builder (`buildSceneSvg`); the interactive React web studio (`shotgraft studio`) enters in Cycle 2 via Track A + Subphase 1B.

### Measurable Thresholds ("Unit Tests for English")

- **Warm 2D Render Latency:** `renderMockup` on a `1920×1080` PNG (`perspective.preset = "none"`) completes in `<= 200 ms` (`p95` warm in-process; cold first-render including bundled font load `<= 500 ms`).
- **Warm 3D Homography Render Latency:** `renderMockup` on a `1920×1080` PNG (`tilt-left`, `tilt-right`, `isometric-float` at 2x-supersampled Lanczos-3) completes in `<= 500 ms` (`p95` warm; CI ceiling `<= 1,000 ms`).
- **CLI Cold Start (Non-Render):** `shotgraft --help`, `shotgraft presets`, and `shotgraft install --dry-run` complete in `<= 500 ms`.
- **MCP Grader Score:** `shotgraft mcp` tool definitions score **`100 / 100` (`A+`)** with `0` deductions across all 16 rules (`G01`–`G16`) of `apigraft grade` (`toolCount = 5`, `estimatedTokens <= 3,000`).
- **Cross-Run Determinism:** Identical `(imageBuffer, ShotSpec)` inputs produce identical pixel dimensions, identical OKLCH `paletteStops` (zero `Math.random()`), and byte-identical canonical `.shotspec.json` sidecars across repeat invocations.
- **8-Client Installer Safety & Idempotency:** `shotgraft install` across all `8` clients (`claude-code`, `claude-desktop`, `cursor`, `vscode`, `gemini-cli`, `codex`, `windsurf`, `cline`) creates `.bak` backups before mutating existing files, preserves unrelated JSON keys and TOML tables/comments, blocks prototype-pollution/TOML injection, and returns `changed: false` on repeat identical runs.
- **Resource & Safety Bounds:** Rejects input files `> 25 MB`, images `> 64 MP` (`8192×8192`), output canvases `> 4096×4096`, and `numOctaves > 9` (rejected at Zod boundary with `VALIDATION_ERROR`, clamped `<= 9` at SVG filter boundary).
- **Target Runtime & Co-Pilot Verification Boundary:** Target runtime is `CLI/daemon` + Node ESM library (`win32`, `darwin`, `linux`); zero physical hardware/audio/hotkey OS boundaries require manual human GUI clicks in Cycle 1—compiled `dist/cli.js` binary + live stdio MCP JSON-RPC roundtrip + live 8-client temp-home `install` verify directly in automated runtime smoke tests.

---

## 3. 12-Layer Decision Table

| Layer                       | Status   | Selected Tech                                                                                                                                                                           | Rationale                                                                                                                                    | Revisit Trigger                                                                                       |
| --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1 Frontend                  | Deferred | None in Cycle 1 (Headless Library, CLI, Stdio MCP, `SKILL.md`; scene builder `buildSceneSvg` emits browser-portable SVG)                                                                | Fastest path to deterministic core engine; skips UI design overhead in Cycle 1 while preparing browser-portable SVG output                   | Cycle 2 immediately after Cycle 1 core ships (`Backlog B-001`)                                        |
| 2 APIs & Backend            | Required | TypeScript 5.x (Node `>= 22.13.0`, ESM), `zod` v4, `@resvg/resvg-js`, `sharp`, `satori` (flexbox overlays only), `@modelcontextprotocol/sdk`, `commander`, bundled SIL OFL `.ttf` fonts | Single-language deterministic engine; Zod v4 as single canonical schema artifact; pure-TS 2x Lanczos-3 homography + `loadSystemFonts: false` | Revisit if native/WASM homography acceleration is needed for `> 4K` batch video (`Backlog B-002`)     |
| 3 Database & Storage        | Lite     | Local workspace filesystem only (`.shotspec.json` sidecars, PNG assets in `docs/assets/`, atomic temp-file + `fs.rename` writes)                                                        | Zero external DB required; fits deterministic local-first CLI/MCP asset generation                                                           | Revisit if Cycle 2 hosted Studio adds user-saved cloud presets                                        |
| 4 Auth & Permissions        | Lite     | Workspace-root path containment (`realpath` ancestor check + Windows reserved-name guard); zero remote auth or credentials in Cycle 1                                                   | Local-only CLI/MCP operates on caller's workspace without remote accounts or secrets                                                         | Revisit if hosted Studio or remote fetch (`Backlog B-004`) adds auth                                  |
| 5 Hosting & Deployment      | Required | npm package (`shotgraft`) exposing library exports (`dist/index.js`), CLI binary (`dist/cli.js`), and `skills/shotgraft/SKILL.md`                                                       | Standard distribution for programmatic Node consumers, `npx shotgraft`, and MCP clients                                                      | Revisit in Cycle 2 when deploying static Visual Web Studio to Vercel / GitHub Pages (`Backlog B-001`) |
| 6 Cloud & Compute           | Lite     | Local host CPU execution (Node ESM, `@resvg/resvg-js` Rust/N-API, `sharp` libvips); zero browser or cloud compute                                                                       | Sub-200ms 2D / sub-500ms 3D rendering offline with zero cloud cost                                                                           | Revisit if offering hosted render API endpoints (`> 100` req/min)                                     |
| 7 CI/CD & Version Control   | Required | GitHub Actions (40-char pinned SHAs, `permissions: contents: read`), `pnpm run check` (`lint` + `typecheck` + `test` + `build`), `gitleaks`                                             | Enforces deterministic quality gates, MCP `100/100` grade checks, and secret hygiene on every PR                                             | Revisit when adding multi-OS native binary release matrix                                             |
| 8 Security & RLS            | Required | Portable path containment, zero outbound network I/O (`EXTERNAL_RESOURCE_BLOCKED`), SVG XXE/script sanitization, `numOctaves <= 9` & `64 MP` bounds, `pnpm audit`                       | Prevents path traversal, SSRF/XXE via SVG, `resvg` panics, and config injection across 8 MCP clients                                         | Revisit if multi-tenant hosted Studio adds user storage (RLS)                                         |
| 9 Rate Limiting             | Deferred | None in Cycle 1 (single-process local CLI/library/stdio MCP)                                                                                                                            | Local tool invoked by developer or host agent; bounded by `25 MB` / `64 MP` / `4096×4096` input caps                                         | Revisit if exposing HTTP API or Cycle 2 `shotgraft studio` local server                               |
| 10 Caching & CDN            | Lite     | In-process bundled font buffer cache + deterministic SVG/PNG outputs for CI artifact caching                                                                                            | Eliminates repeated font disk reads across warm renders (`<= 200 ms`)                                                                        | Revisit when deploying Cycle 2 static Web Studio assets to CDN                                        |
| 11 Load Balancing & Scaling | Deferred | None in Cycle 1 (single-process local execution)                                                                                                                                        | Local CLI/MCP runs per-invocation on developer or CI runner                                                                                  | Revisit if deploying hosted multi-worker render service                                               |
| 12 Error Tracking & Logs    | Lite     | Structured pre-redacted JSON logs to `stderr` only (protecting stdio MCP JSON-RPC `stdout` framing) + typed `ShotgraftErrorCode` envelopes                                              | Clean diagnostics without corrupting MCP stdio transport or leaking host paths/secrets                                                       | Revisit if deploying hosted web/API service with Sentry/Datadog                                       |

---

## 4. T1+ Threat Model Sketch

| Critical Asset                              | Attack / Failure Vector                                                                                                                                                | Deterministic Mitigation                                                                                                                                                                                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Host Workspace Filesystem**               | Path traversal (`../`), symlink escape, Windows reserved names (`CON`, `NUL`, `COM1`), trailing dots/spaces, NTFS ADS (`:`), partial-write corruption                  | `resolveContainedPath()` verifies `realpath` ancestor containment (`path.relative`), rejects Windows-unsafe segments and `:`; writes use sibling temp file + atomic `fs.renameSync`.                                                                                |
| **Air-Gapped Confidentiality (SSRF & XXE)** | Malicious `.shotspec.json` or SVG `iconPath` containing `http(s)://` `<image href>`, `<!DOCTYPE>`/`<!ENTITY>`, `<script>`, or `<foreignObject>`                        | Zero network client in Cycle 1 (`EXTERNAL_RESOURCE_BLOCKED`); `sharp` decodes raster images to base64 PNG; SVG sanitizer rejects `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject`, `on*` handlers, and external `href`; `browser.url` is XML-escaped text only. |
| **Host Availability (DoS & `resvg` Panic)** | `feTurbulence` `numOctaves >= 22` integer overflow panic in `@resvg/resvg-js`; decompression bombs (`> 64 MP`); `> 4096×4096` canvas OOM; degenerate homography matrix | Dual `numOctaves` clamp `1..9` (Zod + SVG generator); `25 MB` file size cap; `sharp(..., { limitInputPixels: 67_108_864 })`; `4096×4096` output dimension cap; convex quad & determinant `> 1e-6` guard.                                                            |
| **Developer MCP Client Configs**            | `shotgraft install` prototype pollution (`__proto__`), TOML key injection, control chars, or destructive overwrite of user's `.claude.json` / `config.toml`            | `SERVER_NAME_REGEX`, `FORBIDDEN_NAMES` set, control-char rejection, `.bak` backup before mutation, atomic temp-file + `rename`, preserving unrelated JSON keys and TOML tables/comments.                                                                            |
| **Stdio MCP Transport Integrity**           | Stray `console.log` or library stdout corrupting JSON-RPC framing                                                                                                      | All logs and diagnostics emit strictly to `stderr` (`SHOTGRAFT_LOG_LEVEL`); `stdout` reserved exclusively for MCP JSON-RPC or explicit `--json` CLI output.                                                                                                         |

---

## 5. Planned Skills & Platform Packs (Cycle 1)

- **Active Core Skills:** `scope`, `test-driven-development`, `verification-before-completion`, `requesting-code-review`, `systematic-debugging` (plus `context7` MCP for Phase 2/3 docs lookup).
- **Skill Budget Compliance:** `5` active core skills (well below the `<= 10` core / `~14` total skill limit). UI skills (`impeccable`, `web-design-guidelines`, `vercel-react-best-practices`) remain dormant until Cycle 2 Studio.

---

## 6. Backlog (Future Cycles)

| ID      | Type    | Item                                                                                                                                                      | Priority / Revisit Trigger                                              | Target Track            |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------- |
| `B-001` | Feature | Interactive Visual Web Studio (`shotgraft studio` on `127.0.0.1:4321` + static Vercel/GitHub Pages build reusing `buildSceneSvg`)                         | Active in Cycle 2, local Studio only (§7)                               | Track A (+ Subphase 1B) |
| `B-002` | Feature | Animated GIF / MP4 terminal & scroll mockup export                                                                                                        | Medium / `> 10` community requests for animated README demos            | Track A                 |
| `B-003` | Feature | Direct programmatic integration helper or preset pack for `apigraft` README generation                                                                    | Medium / After Cycle 1 `v0.1.0` npm publish                             | Track A                 |
| `B-004` | Feature | Opt-in `--allow-remote` HTTPS screenshot fetching with peer-IP SSRF/DNS-rebinding guard                                                                   | Low / Explicit CLI operator demand for remote URL framing               | Track A                 |
| `B-005` | Debt    | Split `ShotgraftError` from `node:os` helper in `src/contracts/envelopes.ts` for zero-Node browser bundling                                               | Low / Start of hosted Studio (`B-009`); not needed by the local Studio  | Track A                 |
| `B-006` | UX/Fix  | Replace `"localhost:3000"` fallback in `src/templates/bezels-desktop.ts:171` with blank/subtle placeholder (or CLI hint when `--url` is omitted)          | Done 2026-12-28 (`049dfaa`)                                             | Track B                 |
| `B-007` | UX/Fix  | Widen diagonal offset/scale in `cascade` layout (`src/templates/scene-builder.ts:323`) so back screens remain clearly visible                             | Done 2026-12-28 (`049dfaa`)                                             | Track B                 |
| `B-008` | Docs    | Add 2-line tip in `skills/shotgraft/SKILL.md`: reuse existing Playwright/Puppeteer at `deviceScaleFactor: 2` before calling `shotgraft` (zero new deps)   | Done 2026-12-28 (`049dfaa`)                                             | Track C                 |
| `B-009` | Feature | Hosted static Studio with an in-browser render path and CLI parity tests                                                                                  | Medium / After the local Studio ships                                   | Track A                 |
| `B-010` | Feature | Studio saves directly into the project folder                                                                                                             | Low / User request after the local Studio ships                         | Track A                 |
| `B-011` | Feature | Studio drag handles for custom perspective corners, and icon upload                                                                                       | Low / User request after the local Studio ships                         | Track A                 |
| `B-012` | Feature | Expose `canvas.pixelRatio` in the CLI and MCP tools for 2x output                                                                                         | Medium / Next CLI or MCP change                                         | Track A                 |
| `B-013` | UX/Fix  | Shadows render as three flat stepped rectangles instead of a blur (`renderFastShadowRects`, `src/templates/scene-builder.ts:495`; used by every PNG path) | High / Before the Studio ships, since its preview shows the same pixels | Track B                 |
| `B-014` | Feature | Studio undo and redo                                                                                                                                      | Medium / User request after the local Studio ships                      | Track A                 |
| `B-015` | UX/Fix  | CLI `--dark-light` cannot replay a spec file, so a pair needs two commands                                                                                | Low / Next CLI change                                                   | Track A                 |
| `B-016` | UX/Fix  | `browser-arc` and `browser-chrome` produce identical pixels, so 13 frame names give 12 looks                                                              | Medium / Before the Studio frame strip is built                         | Track B                 |
| `B-017` | UX/Fix  | A fourth `paletteStops` colour is accepted but never drawn                                                                                                | Low / Next background change                                            | Track B                 |
| `B-018` | UX/Fix  | A truncated image still renders without an error when colours are fixed and the output is tilted and over 1600 px wide, or is a two-image cascade         | Medium / Next engine change                                             | Track B                 |

---

## 7. Cycle 2 Delta Specification: Local Visual Web Studio (Approved 2026-12-28)

### Goal

`shotgraft studio` opens a local page where a developer adds screenshots or terminal text, adjusts the mockup visually, and downloads a PNG identical to what the CLI produces.

### Confirmed by the User (2026-12-28)

- Runs locally on `127.0.0.1` using the existing Node engine. No hosted site this cycle.
- Edits 1–4 images or terminal text blocks, all five layouts, frames, backgrounds, grain, shadows, tilt presets, canvas, and headline text.
- Downloads PNG, plus the recommended outputs below.

### Outputs

- PNG, or a matched dark and light PNG pair.
- `.shotspec.json` export and re-open. Browsers hide file locations, so image entries hold only the file name; re-opening asks for those images again.
- Copyable `shotgraft render <name>.shotspec.json --out <name>.png` command and GitHub `<picture>` Markdown.

### Non-Goals

Hosted site, accounts, telemetry, saved projects, direct repo writes, custom corner dragging, icon upload, and mobile editing. A re-opened spec keeps its custom `quad`. An `iconPath` is reported as unsupported, never silently dropped.

### Measurable Requirements

- **Parity:** For the same images and spec, decoded Studio PNG pixels equal `renderMockup` / `composeMockup` / `renderHeroBanner` output.
- **Preview speed (idle machine, 1920×1080 input, 1600×900 output):** updated preview within `500 ms` (2D) and `800 ms` (3D) of the last change, including a `150 ms` debounce.
- **Startup:** page reachable within `1,000 ms` of running the command.
- **Stale results:** an older render never replaces a newer one.
- **States:** empty, loading, success, partial error (last good preview stays visible), and fatal error (server unreachable, with the restart command).
- **Accessibility:** WCAG 2.1 AA, full keyboard operation, usable from `1024 px` wide.
- **Package:** no new runtime dependencies; client JavaScript `<= 250 kB` gzip; packed npm size `<= 1.2 MB` (currently `550.7 kB`).

### Layer Changes

| Layer            | Cycle 2 Status | Choice                                                                                                     | Revisit Trigger            |
| ---------------- | -------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1 Frontend       | Required       | Client-only React 19 app built by Vite and shipped as static files; no SSR because there is no public page | Hosted Studio (`B-009`)    |
| 2 APIs & Backend | Required       | `node:http` server as a thin wrapper over the library                                                      | More than one local client |
| 8 Security       | Required       | Loopback bind, Host and Origin checks, session token, strict CSP                                           | Any non-loopback access    |
| 9 Rate Limiting  | Lite           | One active render and one waiting; otherwise `429`                                                         | Hosted render API          |

All other layers keep their Cycle 1 decision.

**New development dependencies (approved 2026-12-28):** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`. They are bundled at build time and not installed by package users.

**Config edits (approved 2026-12-28):** `tsconfig.json` (JSX and DOM types), `package.json` build script.

### Threat Model Delta

| Threat                                           | Mitigation                                                                                   |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| A website the user visits calls the local server | Random per-run token required on every `/api` request; exact `Origin` match; no CORS headers |
| DNS rebinding                                    | Reject any `Host` other than `127.0.0.1:<port>` or `localhost:<port>`                        |
| Access from the network                          | Bind to `127.0.0.1` only; no option to change it                                             |
| Oversized uploads                                | Existing 25 MB and 64 MP limits per image; `105 MB` total body, enforced while streaming     |
| Malicious text or spec                           | Same Zod validation and escaping as the CLI; CSP blocks inline and remote scripts            |
| Reading project files                            | No endpoint accepts a path; static files come from a fixed list                              |

### Design Surface

One app surface (a tool, not marketing). Subphase 1B design owner: `impeccable`. The user chose the Contact Sheet direction; visual rules live in `DESIGN.md`. Product truth lives in `PRODUCT.md`.
