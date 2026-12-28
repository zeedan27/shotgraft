# shotgraft — Progress & Verification Log

## Cycle 1 Summary (2026-12-15 to 2026-12-26)

- Shipped the headless library, CLI, stdio MCP server, 8-client installer, and Agent Skill to `https://github.com/zeedan27/shotgraft`; CI green.
- Follow-up fix `e087c14`: 3D perspective now renders at native resolution up to 1600 px.
- Not done: npm publish of `shotgraft@0.1.0` (needs `npm login`).
- Full log: `architecture/archive/cycle-01.md`.

---

## Pre-Cycle 2 Track B Batch: `B-006`, `B-007`, `B-008` (2026-12-28)

- **Symptoms:** Browser frames showed an invented `localhost:3000`; cascade back screens were reduced to thin slivers.
- **Root causes:** Hardcoded URL fallback in `src/templates/bezels-desktop.ts`; cascade offset of 8% capped at 64×48 px in `src/templates/scene-builder.ts`.
- **Fix:** Empty pill when no `url` or `title` is set; cascade offset targets 14% per axis, bounded by available room and 60% of the smallest fitted card, and never below the earlier step; `SKILL.md` 2x-capture tip.
- **Regression proof:** Eight new tests. Seven failed before the matching change; the real-image visibility test already passed on the first version of the fix. Renders inspected at 2–4 screens on `readme-preview`, and at 4 screens on `readme-hero` (plain, titled, and phones).
- **Review:** One independent adversarial review. It found off-canvas cards on small areas, lost overlap with narrow images, and weak tests; all were fixed. The follow-up diff was checked by the orchestrator, not by a second independent reviewer.
- **Known limit:** Four screens on a titled `readme-hero` stay very small, because the title leaves little height.
- **Local Checks: PASS.** `pnpm run check` exit 0: 69 files linted, typecheck and build clean, 10/10 test files, 97/97 tests.
- **Target Acceptance:** NOT PERFORMED (not pushed, so CI has not run).
- **Timing note:** Earlier runs missed the 200 ms render and 500 ms cold-start limits while unrelated programs held the CPU at 100%; a clean build of `5f72ad8` missed them too. Both pass at normal load with limits unchanged.
- **Status:** Committed locally as `049dfaa`.

---

## Cycle 2 — Delta Subphase 1A (2026-12-28)

- **Browser probe:** `esbuild --platform=browser` fails on `scene-builder.ts` and `homography.ts` (`node:os`) and on `templates/index.ts` (`node:fs`, `node:path`, `node:url`, `node:os`). `contracts/shot-spec.ts` bundles cleanly. `buildSceneSvg` contains no perspective handling, so SVG alone cannot preview 3D tilt.
- **User decisions:** Local first; full ShotSpec editing; PNG download plus recommended outputs; fix batch before the Studio.
- **Ruling:** "Recommended outputs" read as PNG, `.shotspec.json`, and copyable command/Markdown, excluding direct repo writes. Confirmed at the checkpoint.
- **Status:** Approved by the user 2026-12-28, including the new development dependencies and config edits.

---

## Cycle 2 — Delta Subphase 1B (2026-12-28)

- **User decisions:** Main use is a developer polishing a README; adding a screenshot shows a finished look first, with fine controls one level deeper; only the wordmark with its orange cursor block is fixed.
- **Direction round:** The roll assigned Contact Sheet (`seed:0b133bc9fd5cc88c`). Five HTML sketches use real engine renders of a synthetic sample app, and are served on the local decision page.
- **Findings:** Frame options look alike at thumbnail size, so frame previews must crop to the top-left corner. Warm full-size renders took 115–145 ms each. PNG shadows show hard steps (`B-013`).
- **User choice:** Contact Sheet.
- **Plan checks against the engine:** Tilted renders took 250–510 ms, so only the Tilt strip renders tilted cells. The CLI rejects `--dark-light` with a spec file (`B-015`). Single-screen renders ignore captions. Pixel comparison showed that single layout drops extra screens, the two browser frames are identical (`B-016`), and a fourth gradient colour is ignored (`B-017`).
- **Status:** Direction, `DESIGN.md` seed, and screen plan written. Gate 1 approved by the user 2026-12-28 (`95e2572`). No `src/` changes.

---

## Cycle 2 — Phase 3 Planning (2026-12-28)

- **Phase 2:** Not applicable; no external service.
- **Upload trial (Node 26.13):** Built-in `FormData` parsed four 25 MB images in 1.5 s at about 580 MB memory. Going over the limit reset the connection before the client saw `413`. Must be repeated on Node 22, the CI version.
- **Client bundling:** `canonicalizeShotSpecJson` shares a file with renderer imports, so Slice 1 moves it.
- **Consistency Audit:** Checked the plan against `AGENTS.md`, `findings.md` §7, `schemas.md` §6, `DESIGN.md`, and the screen plan. Fixed: header owned by two slices, licence check before the fonts exist, no source for the spec `name`. No critical or high gaps remain. Two approvals are open (font packages, server details).
- **Status:** Plan, font packages, and server details approved by the user 2026-12-28.

---

## Cycle 2 — Phase 3 Build

### Slice 1: Shared Contracts (2026-12-28)

- **Baseline repair:** `pnpm run check` failed on the planning commits because four Markdown files were not formatted. Fixed in `8501c63`; spacing changes only.
- **Built:** `STUDIO_ERROR` (exit `1`), the browser-safe `readme-text.ts`, and `src/studio/contract.ts`.
- **Ruling:** `escapeXml` moved too, because `generatePictureMarkdown` needs it and its old file reaches `node:os`. The old import path still works. This makes five source files instead of four.
- **Review:** One independent read-only review: no Critical, High, or Medium findings. Two Low test gaps fixed (Node globals such as `process`, and unchecked header names). Both new tests were shown to fail when the fault was introduced.
- **Local Checks: PASS.** The same steps as `pnpm run check`, run in parallel with the timed tests alone: lint, typecheck, build, 11/11 test files, 109/109 tests.
- **Timing note:** One earlier run missed the render and cold-start limits; three later runs passed with limits unchanged. The cause was not confirmed.
- **Target Acceptance:** NOT PERFORMED (not pushed).
- **Commit:** `377f88b`.

### Slice 2: Local Server and Its Guards (2026-12-28)

- **Built:** `src/studio/server/` with the request guard, in-memory static files, `/api/presets`, and clean shutdown. Nothing starts it for users until Slice 4.
- **Review:** One review against the contract and one from code alone. Neither got past the Host, Origin, or token checks, or read a file. No Critical or High findings.
- **Fixed from review:** refused uploads were read without limit and were invited by `100 Continue`; a `.woff` file stopped startup; a linked `assets` folder was followed; link refusal and `PUT` without Origin were untested. The follow-up review found that the discard step would have taken bytes Slice 3 needs, so it now runs only when an answer is sent. The orchestrator checked that last change, not the reviewer.
- **Fault checks:** following links, checking Origin only on `POST`, and listening on every address each made a test fail.
- **Ruling:** the Windows shared-port case is documented in `architecture/studio.md` and not detected, because the printed URL still works.
- **Local Checks: PASS.** Same steps as `pnpm run check`, in parallel with the timed tests alone: lint, typecheck, build, 12/12 test files, 155/155 tests on Node 26.13.
- **Timing note:** The timed tests failed once more on the first run after new code, then passed unchanged on every later run. Cause still not confirmed.
- **Target Acceptance:** NOT PERFORMED. Not pushed, so Node 22 and Linux are untested.

### Slice 3: Render Route (2026-12-28)

- **Built:** `POST /api/render` with a two-place queue, body limits, form parsing, and the three library render functions. Pixels match the library for 0, 1, 2, and 4 slots, terminal text, tilt, and light theme.
- **Review:** One independent review, then a second round on the fixes. Round one found one Critical, two High, and two Medium problems; all are closed, each with a test shown to fail without its fix.
- **Postmortem (Critical):** Symptom: a truncated PNG ended the whole process. Root cause: `src/renderer/pipeline.ts` decoded slots alongside the palette step, and nothing handled the slot's rejection when the palette step failed first. The bug predates the Studio and also affected the MCP server. Fix: every slot promise gets a handler, and decode errors become `UNSUPPORTED_FORMAT`. Prevention: rule added to `architecture/renderer.md` §2.
- **Also fixed:** uploads from departed clients stayed in memory; a client that left during a blocking render still had its own render started; a corrupt image could return `500`.
- **Ruling:** `src/renderer/pipeline.ts` joined the slice, making five source files, because the route would otherwise ship a crash. Rendered output is unchanged.
- **Ruling:** an admitted body is read at once, not when its turn comes, because an unread body hides a disconnect. Cost: two uploads can be in memory together.
- **Local Checks: PASS.** Same steps as `pnpm run check`, run in separate groups: lint, typecheck, build, 13/13 test files, 210/210 tests on Node 26.13.
- **Timing note:** Two disk-heavy tests timed out once while running beside the 105 MB upload tests. They passed alone three times and in the final run. The project's own `check` runs files one at a time.
- **Target Acceptance:** NOT PERFORMED. Not pushed, so Node 22 and Linux are untested. Two things to check there: form parsing on Node 22, and the disconnect test, whose three event-loop turns were measured only on Windows.

### CI Proof for Slices 1–3 (2026-12-29)

This replaces the "NOT PERFORMED" target status in the pre-Cycle 2 batch and Slices 1–3 above.

- **Target Acceptance:** VERIFIED on `784cd28`, Ubuntu, Node 22.24.0. `pnpm run check` passed with 210/210 tests in 13 files; the production audit and gitleaks were clean. Run: `https://github.com/zeedan27/shotgraft/actions/runs/52365675245`.
- **Slice 3 watch items:** Form parsing and the disconnect test both passed. This is one run, so it does not rule out an occasional timing failure in the disconnect test.
- **Redaction:** Removed a Windows home path from `architecture/archive/cycle-01.md`. It held no secret, and it remains in the public git history.

### Slice 4: `shotgraft studio` and the Page Build (2026-12-29)

- **Built:** the `studio` command (port order, `--open`, clean stop) and the Vite build of a minimal React page into `dist/studio`. The page says the editor is not ready; Slices 5–12 fill it.
- **Compiled-runtime proof (Windows, Node 26.13):** the page mounts in a real browser under the CSP; `/api/presets` answers `200` with the page's token and `403` without it, and the refusal appears in the live log. A real `Ctrl+C` with a browser tab open exits with `0`. A port in use exits with `1` and a bad port with `2`, each with a clear message. Start to page took 603–929 ms over five runs, against a limit of 1,000 ms.
- **Review:** One independent review: no Critical, one High, one Medium, and several Low findings. The fixes were checked by the orchestrator, not by a second reviewer.
- **Fixed from review:** on Windows, `--open` could run a `rundll32.exe` planted in the current directory (High); the shell's `NODE_ENV` could publish React's development build (Medium; also found by the orchestrator); the stale-build check ignored the page; two behaviours had no test. `windowsHide` was dropped because it might open the browser hidden.
- **Fault checks:** removing the write-error listeners, keeping the signal handler while closing, and using a bare opener name each made a test fail. A build with `NODE_ENV=development` now gives the same production page.
- **Ruling:** Windows opener failures, a delayed stop during a blocking render, browser types in server code, and React outside `pnpm audit --prod` are documented in `architecture/studio.md` and `maintenance.md`, not changed. The full `pnpm audit` is clean.
- **Biome:** accepts the HTML and CSS files without a config change.
- **Local Checks: PASS.** Same steps as `pnpm run check`, with the tests run in groups: lint, typecheck, build, 14/14 test files, 247 passed and 2 skipped on Node 26.13.
- **Timing note:** The 200 ms render test failed six times in a row (269–908 ms) before passing unchanged. The base commit `a91956a`, run alternately with this tree, failed too (333–2,045 ms). The laptop was on battery with a slowed, busy CPU. Two other tests timed out once while the reviewer was using the machine.
- **Target Acceptance:** VERIFIED on `8b825a4`, Ubuntu, Node 22.24.0. `pnpm run check` passed with 249/249 tests in 14 files and none skipped, so the compiled `SIGINT` and `SIGTERM` stops ran there. The production audit and gitleaks were clean. Run: `https://github.com/zeedan27/shotgraft/actions/runs/52381005022`.
- **[PENDING CO-PILOT VERIFICATION]:** `--open` starting the real default browser on Windows. Tested only with a stand-in.

### Slice 5: State and Options (2026-12-29)

- **Built:** `src/studio/client/state/`: the reducer, the render request, and the option cells for all seven tabs. Rules are in `architecture/studio.md` §6. Nothing on the page uses them until Slices 6–8.
- **Review:** One independent review: no Critical, one High, five Medium, and five lower findings. Ten were fixed; one was kept as designed (first ruling). The orchestrator checked the fixes, not a second reviewer.
- **Fixed from review:** adding a screenshot rewrote the layout and size of a spec opened without screens (High); Custom could start from the wrong size, or restore a size too large for 2x; headline only and a removed screen lost the user's layout; terminal-only frame cells and one headline cell showed identical pictures as different options; more cells were flattened than the approved plan says.
- **Failing first:** the new modules' tests first failed because the modules did not exist. For the review fixes, 17 tests failed before the change, 16 of them on their assertion.
- **Ruling:** a cleared address stays empty instead of falling back to the window title. Cost if wrong: one line.
- **Ruling:** with terminal text only, frames the engine ignores are unavailable. The plan did not cover this case.
- **Ruling:** a second screen brings back the last layout for several screens; `side-by-side` is only the first default.
- **Browser check:** NOT APPLICABLE. This slice has no visible part.
- **Local Checks: PASS.** `pnpm run check` exit 0: 15/15 test files, 330 passed and 2 skipped on Node 26.13.
- **Timing note:** An earlier full run failed one CLI render test at its 5 s limit (5.4 s) while the reviewer was using the machine. It passed unchanged in the final run. The cause was not confirmed.
- **Target Acceptance:** NOT PERFORMED (not pushed).
