# shotgraft — Task Plan (Cycle 2: Local Visual Web Studio)

> **Protocol:** S.C.O.P.E. Phase-by-Phase Execution. Plan one active phase or subphase at a time. Stop at every phase boundary and gate for explicit user approval. Cycle 1 is archived in `architecture/archive/cycle-01.md`.

---

## Pre-Cycle Track B Batch (`B-006`, `B-007`, `B-008`)

- [x] Reproduce the invented URL and the hidden cascade screens
- [x] Failing tests first, then the fix, SOP update, and `SKILL.md` tip
- [x] Independent adversarial review with all accepted findings resolved
- [x] Full `pnpm run check` green, then commit (`049dfaa`)

---

## Phase 1: Delta Specification (`B-001`)

### Delta Subphase 1A: Functional, Stack & Contract Specification

- [x] Probe browser portability of the engine and confirm the current npm and CI state
- [x] Clarify runtime, editing scope, outputs, and fix-batch order with the user
- [x] Draft functional scope, layer changes, and threat model (`findings.md` §7)
- [x] Draft the Studio HTTP and CLI contract (`architecture/schemas.md` §6)
- [x] Draft `ADR-008`
- [x] **Phase 1A Checkpoint:** user approved scope, stack, dependencies, and contract (2026-12-28)

### Delta Subphase 1B: Design & UI Specification

Owner: `impeccable` (Operate mode, code-led). No files under `src/`.

- [x] Read the owner's `SKILL.md`, `new-work`, `new-work-world`, `init`, `operate`, and `craft-floor` references
- [x] Product interview (main use, first result, brand limits) and `PRODUCT.md`
- [x] Derive seven grounded worlds, run `concept-seed`, and judge its challengers
- [x] Sketch the first viewport of each direction as HTML and serve the decision page
- [x] User picked Contact Sheet (2026-12-28)
- [x] Record the direction contract, seed `DESIGN.md`, and the screen and state plan
- [x] **Visual Vibe Gate (2026-12-28):** user approved the direction, `DESIGN.md` seed, and plan below

#### Screen and State Plan

The Studio is one page. Visual rules are in `DESIGN.md`; the first viewport is in `.impeccable/surfaces/src-studio.md`.

**Areas**

| Area             | Contents                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header           | Wordmark, file name, mockup Dark/Light switch, Open spec, Copy menu, Download button with a menu                                                                  |
| Screens (left)   | 1–4 screens with name; add screenshot, add terminal text, reorder, replace, remove; caption field when there are two or more, because one screen shows no caption |
| Preview (centre) | The rendered PNG, canvas name, output size, and render time                                                                                                       |
| Controls (right) | Settings for the open tab. Common ones first, the rest under "All settings"                                                                                       |
| Options (bottom) | Tabs and a strip of real renders                                                                                                                                  |

**Tabs**

| Tab        | Strip                                                   | Controls at right                                                                                                |
| ---------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Layout     | 5 layouts; those needing 2+ screens say so              | Gap for side-by-side and grid; columns for the grid                                                              |
| Canvas     | 5 sizes and Custom                                      | Padding; 1x or 2x output; width and height for Custom                                                            |
| Frame      | 13 frames, cropped to the top-left corner, never tilted | Title, address, or before/after labels when the frame shows them; corner radius; border ring                     |
| Background | 7 backgrounds; Custom gradient opens colour fields      | Colours and angle, or dot opacity, when they apply. All settings: grain on/off, amount, frequency, octaves, seed |
| Tilt       | 4 presets, plus "From spec" when a file has a `quad`    | None                                                                                                             |
| Shadow     | 4 presets, cropped to a lower corner                    | Strength                                                                                                         |
| Headline   | 3 positions once there is text                          | Title, subtitle, badge                                                                                           |

Option names follow the CLI preset names, so a choice is easy to find in a spec file. The sketch's "Browser, slim" and "Browser, tabs" were placeholder names.

**Engine behaviour the Studio must account for** (confirmed with real renders)

- Single and hero-banner draw only the first screen. Adding a second screen switches the layout to side-by-side, and both choices become unavailable while there are two or more. A spec opened in that state keeps its layout and shows "Only the first screen is visible".
- `browser-arc` and `browser-chrome` render identically (`B-016`). Until that is fixed, the strip shows one Browser cell and keeps whichever name an opened spec uses.
- Backgrounds use at most three colours (`B-017`), so the Studio offers two or three. A fourth colour in an opened spec is kept and reported as unused.

**Page states**

| State         | What the user sees                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty         | The preview area is a large drop target: "Drop a screenshot here", with Choose file, Paste terminal text, Headline only, and Open spec. Strip cells are blank and tabs are disabled |
| First result  | A finished mockup from the default settings, with the Frame tab open                                                                                                                |
| Updating      | The last preview stays at full strength; "Updating" replaces the render time after 300 ms                                                                                           |
| Ready         | Preview, output size, and render time                                                                                                                                               |
| Partial error | The last good preview stays. A message below it names the problem and the fix; the field at fault is marked. Download is disabled until the current settings render                 |
| Disconnected  | "The Studio has stopped. Run `shotgraft studio` and reload this page." Settings stay visible, and Save spec still works because it needs no server                                  |
| Headline only | No screens: a hero banner. Frame, Tilt, and Shadow are disabled with a reason                                                                                                       |

After a restart the session token changes, so reloading is required and unsaved work is lost. The disconnected message therefore offers Save spec first.

**Smaller states**

- **Strip cell:** blank, rendering, ready, chosen, hover, focus, unavailable, and failed. A failed cell keeps its name and can still be chosen.
- **Rejected file:** wrong type, over 25 MB, over 64 megapixels, or a fifth screen. The message names the file and the limit; accepted files are still added.
- **Text over its limit:** a counter appears near the limit, and the field says how much to remove.
- **Colours or custom size invalid:** message beside the field; the last valid preview stays.
- **Copied:** the button confirms for two seconds. If the clipboard is blocked, the text appears selected for manual copying.

**Opening a spec**

1. Invalid file: name the first problem and leave current work untouched.
2. Replacing existing work: ask first.
3. Images needed: list each file name with a drop slot, and match dropped files by name. The preview waits for all of them; "Remove this screen" is available.
4. Icon in the spec: a persistent note says the Studio leaves it out of PNGs, while saved specs keep it.

**Saving and copying**

- **Download menu:** PNG, dark and light PNGs, and spec file. The pair downloads two files and switches the macOS frame with the theme.
- **Name:** a spec's `name` is kept when opened. Otherwise it comes from the first image, or `shotgraft-mockup` without one, cut to 80 characters. Download names use it with unsafe characters replaced.
- **Copy menu:** render command and GitHub `<picture>` Markdown.
- The spec stores image names only, so the copy confirmation says to run the command from the folder that holds the images and the spec.
- The CLI rejects `--dark-light` with a spec file. For a pair, copy two commands using `--theme`, plus `--frame macos-dark` or `macos-light` when a macOS frame is used.
- Two different images with the same name cannot be told apart in a spec. Saving or copying asks the user to rename one; PNG download still works.

**Render order**

1. Send one request at a time. The preview always goes before strip cells.
2. A change pauses the strip at once, so the running cell usually finishes within the 150 ms debounce.
3. Render only the open tab's cells, visible ones first. Keep results until a setting that affects them changes.
4. Ignore any result older than the current settings.
5. Frame, background, and shadow cells render flat even when the mockup is tilted.

Measured here on 2026-12-28 with a 1440 × 900 image: 115–270 ms flat and 250–510 ms tilted; 13 tilted frames took 4.9 s, which is why rule 5 exists. **Risk:** a tilt cell still running can push the preview near its 800 ms limit. Phase 3 must measure this case; if it fails, the Tilt strip waits until the preview has been idle for one second.

**Keyboard and assistive technology**

- Order: header, screens, preview, tabs, strip, controls. A skip link leads to the preview.
- Tabs and strip cells use arrow keys, Home, and End. The strip is a radio group, so moving chooses the option after the debounce.
- Reordering screens has Move earlier and Move later buttons as well as dragging.
- `Ctrl/Cmd+V` adds an image when no text field is focused. No other shortcuts this cycle.
- One polite live region announces finished renders and errors. Strip progress is not announced.
- Focus rings are ink on light areas and white on film. Pointer targets are at least 24 × 24 px.

**Window sizes**

| Window             | Change                                                      |
| ------------------ | ----------------------------------------------------------- |
| 1200 px and wider  | As sketched; extra width goes to the preview                |
| 1024–1199 px       | Screens column 96 px, controls 256 px                       |
| Under 760 px high  | Strip cells 112 × 70 px                                     |
| Under 1024 px wide | Page scrolls sideways; no separate mobile layout this cycle |

**Reviews needed at Phase 4:** empty, first result, four screens, terminal text, tilted, partial error, missing images, disconnected, 1024 px wide, and keyboard focus.

### Gate 1 Approval (Hard Stop)

- [x] 1A and 1B locked; user approved 2026-12-28

---

## Phase 2: Connections

Not applicable. The Studio adds no external service, secret, webhook, or MCP server.

---

## Phase 3: Build Plan

**Status:** Approved by the user 2026-12-28, including the two items at the end of this phase. Slices 1–5 done; Slice 6 is next. CI proved Slices 1–4 on Node 22 and Linux (`8b825a4`).

### Rules for Every Slice

1. Update the SOP first, then write a failing test, then the code.
2. At most five files under `src/` per slice. Run one slice per batch when it has UI, otherwise up to two, then stop.
3. `pnpm run check` passes with no limit or test weakened, followed by an independent read-only review of the diff.
4. UI slices are also checked in a real browser against the **compiled** `node dist/cli.js studio`, never only the Vite page.
5. Update this file and `progress.md`, then commit named files before the next slice.
6. The `executor` agent writes the code from the slice text; the orchestrator checks the diff and reruns the proof.

**Testing without new test packages:** rules and state live in plain TypeScript modules tested in Node. Components get markup tests through `react-dom/server`. Focus, clipboard, drag, paste, and layout are checked in the browser and recorded in `progress.md`.

### Shared Interfaces

| Interface                                                                            | Made in | Used in    |
| ------------------------------------------------------------------------------------ | ------- | ---------- |
| `src/studio/contract.ts`: slot schema, route, header, and limit names                | 1       | 2, 3, 5, 6 |
| `src/contracts/readme-text.ts`: spec JSON and `<picture>` text, free of Node imports | 1       | 12         |
| `startStudioServer({ port, assetsDir }) → { url, close }`                            | 2       | 3, 4       |
| `StudioState`, `studioReducer`, `toRenderRequest(state)`                             | 5       | 6–12       |
| `stripCells(tab, state)`: names, availability, crop, and the spec for each cell      | 5       | 6, 8       |
| `RenderScheduler`: one request at a time, preview first, stale results dropped       | 6       | 7, 8, 12   |

Client code may import `src/contracts/shot-spec.ts`, `src/contracts/readme-text.ts`, and `src/studio/contract.ts` only. It must not import `envelopes.ts` values, because that file uses `node:os`.

### Slices

- [x] **Slice 1: Shared contracts**
  - Files: `src/contracts/envelopes.ts`, `src/contracts/readme-text.ts`, `src/renderer/readme-assets.ts`, `src/security/input-guard.ts`, `src/studio/contract.ts`
  - Add `STUDIO_ERROR` (exit `1`). Move `canonicalizeShotSpecJson` and `generatePictureMarkdown` without changing behaviour; existing exports and tests stay untouched.
  - Tests: exit code; slot limits (0, 4, 5, text at 32,768 and 32,769 characters); no Node import reachable from the client-safe files.
- [x] **Slice 2: Local server and its guards**
  - Files: `src/studio/server/request-guard.ts`, `static-assets.ts`, `server.ts`
  - Loopback bind, Host and Origin checks, token, CSP and other headers, fixed file list, `/api/presets`, 404 and 405 answers, clean close.
  - Tests over real HTTP: wrong or missing Host, Origin, and token; `../` and encoded paths; port in use; no CORS header; unreachable through the machine's network address.
- [x] **Slice 3: Render route**
  - Files: `src/studio/server/upload.ts`, `render-queue.ts`, `render-route.ts`, `server.ts`, plus `src/renderer/pipeline.ts` for the decoding crash found in review
  - Admit to the queue before reading the body. Parse with Node's built-in `FormData`. Drop a waiting job when its client disconnects. Remove `iconPath` and `inputs` before rendering.
  - From the Slice 2 review: `100-continue` uploads already reach the handler unanswered, so call `writeContinue()` only after admission. Use `renderMockup` for one slot, as the CLI does; `composeMockup` would draw the caption. Replace the test that expects `/api/render` to be `404`.
  - Consumes `StudioSlotsSchema`, `STUDIO_FORM_FIELDS`, `STUDIO_LIMITS`, and the three library render functions. Produces the working `/api/render`; `startStudioServer` keeps its signature.
  - Tests: decoded pixels equal the library for 0, 1, 2, and 4 slots, terminal text, tilt, and light theme; 25 MB and 105 MB limits; a readable `413`; third simultaneous request gets `429` with `Retry-After`; malformed body; engine error; no files written.
- [x] **Slice 4: `shotgraft studio` and the page build**
  - Files: `src/cli/studio-command.ts`, `src/cli.ts`, `src/studio/client/index.html`, `main.tsx`, `App.tsx`
  - Config: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, new `vite.config.ts`, and the approved React and Vite packages. Build order is `tsup`, then Vite into `dist/studio`, because `tsup` empties `dist`.
  - From the Slice 2 review: set `build.assetsInlineLimit: 0`, because the CSP blocks inlined `data:` files. Keep running if the terminal reading the log goes away; today a refused request then ends the process.
  - Tests: port order and invalid ports; `--open` only when asked; the compiled command serves the page within 1,000 ms and stops on `Ctrl+C`; the npm package contains the page. Confirm Biome accepts the HTML and CSS files; if it needs a config change, ask first.
- [x] **Slice 5: State and options**
  - Files: `src/studio/client/state/studio-state.ts`, `render-request.ts`, `strip-cells.ts`
  - Every rule in the screen plan that needs no screen: layout switch at two screens, headline-only defaults (`hero-banner`, `readme-hero`), macOS frame following the theme, one Browser cell, disabled tabs, crops, flat cells.
  - Tests: literal expected specs for each rule, including changing a setting, switching tabs, and changing back.
- [ ] **Slice 6: Scheduler and API client**
  - Files: `src/studio/client/api.ts`, `render-scheduler.ts`
  - Tests with a manual clock and a fake server edge: 150 ms debounce, preview before cells, late results ignored, strip paused by edits, `429` retry, disconnect, failed cell.
- [ ] **Slice 7: First screenshot to preview**
  - Files: `src/studio/client/App.tsx`, `Header.tsx`, `EmptyState.tsx`, `Preview.tsx`, `styles.css`
  - Config: `package.json` and `pnpm-lock.yaml` for the two font packages. Their licence files ship with the page.
  - Drop, choose, or paste an image; preview with empty, first result, updating, ready, partial error, and disconnected states; Dark/Light switch.
  - Browser proof: preview within 500 ms; a real server stop shows the disconnected message and a server failure reaches the log.
- [ ] **Slice 8: Options strip**
  - Files: `src/studio/client/OptionTabs.tsx`, `OptionStrip.tsx`, `PencilMark.tsx`, `App.tsx`, `styles.css`
  - Tabs, real renders, keyboard use, pencil mark, and reduced motion.
  - Browser proof: 3D preview within 800 ms **while Tilt cells are rendering**, and while tilted Layout, Canvas, or Headline cells are. If it fails, apply the idle rule in the screen plan.
- [ ] **Slice 9: Controls**
  - Files: `src/studio/client/Fields.tsx`, `ControlsPanel.tsx`, `controls.ts`, `App.tsx`, `styles.css`
  - Every setting in the Tabs table, inline limits, and "All settings".
  - Tests: every editable `ShotSpec` field has exactly one control, and its limits come from the schema.
- [ ] **Slice 10: Several screens and terminal text**
  - Files: `src/studio/client/ScreensPanel.tsx`, `TerminalTextDialog.tsx`, `App.tsx`, `styles.css`
  - Add, replace, reorder, remove, captions, file rejections, and headline only.
  - From Slice 5: `replace-screen` uses the new screen as given, so pass the old caption in. Screen ids must be unique; the reducer does not check.
- [ ] **Slice 11: Open a spec**
  - Files: `src/studio/client/state/open-spec.ts`, `OpenSpecDialog.tsx`, `App.tsx`, `styles.css`
  - Matching images by name, missing images, replace warning, and notes for icons, fourth colours, and hidden screens. `quad` survives.
  - Tests: CLI spec opened and saved again keeps every field except image paths, which become file names.
- [ ] **Slice 12: Download and copy**
  - Files: `src/studio/client/state/exports.ts`, `ActionMenus.tsx`, `Header.tsx`, `App.tsx`, `styles.css`
  - PNG, dark and light pair, spec, commands, Markdown, name conflicts, and blocked clipboard.
  - From the Slice 5 review: build the saved spec from the draft, not from `toRenderRequest`, which leaves out `iconPath` and a single screen's caption.
  - Tests: run each copied command through the real CLI and compare decoded pixels with the Studio PNG, including names with spaces and quotes.
- [ ] **Slice 13: Finish the build**
  - Files: `src/studio/client/styles.css`, `App.tsx`, plus any one component that fails a check
  - Window sizes, live announcements, focus order, and contrast. Update `README.md`, `skills/shotgraft/SKILL.md`, and `architecture/maintenance.md`.
  - Tests in `check`: client JavaScript at most 250 kB gzip; packed npm size at most 1.2 MB; no remote URL loaded by the page.
- [ ] **Convergence Audit**, then **Phase 3 Checkpoint — STOP**

**Order:** 1 → 2 → 3 → 4, and 1 → 5 → 6. Slice 7 needs 4 and 6; 8–12 follow 7 in order.

**Main risks:** strip renders slowing the preview (measured in Slice 8), browser-safe imports (tested in Slice 1), and upload behaviour on Node 22, the CI version (proven by CI on `784cd28`).

**Before release, not before Slice 1:** smooth shadows (`B-013`) and distinct browser frames (`B-016`), as separate Track B fixes. The Studio picks up the shadow fix without changes; `B-016` also needs the single Browser cell split in two.

### Approved With This Plan (2026-12-28)

1. Two more development packages, both OFL-1.1 and copied into the page at build time: `@fontsource-variable/archivo` and `@fontsource/jetbrains-mono`.
2. The server details in `architecture/schemas.md` §6.

**Versions:** pin exact versions. Use the Vite already in the lockfile (`8.4.3`), and choose releases at least 14 days old, because several current ones were published within the last week.

---

## Phases 4–5

_Placeholders. Each is planned on entry._
