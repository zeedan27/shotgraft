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

| Area             | Contents                                                                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header           | Wordmark, file name, mockup Dark/Light switch, Open spec, Copy menu, Download button with a menu                                                                 |
| Screens (left)   | 1–4 screens with name; add screenshot, add terminal text, reorder, replace, remove; caption field when there are two or more, because one screen shows no caption |
| Preview (centre) | The rendered PNG, canvas name, output size, and render time                                                                                                      |
| Controls (right) | Settings for the open tab. Common ones first, the rest under "All settings"                                                                                      |
| Options (bottom) | Tabs and a strip of real renders                                                                                                                                 |

**Tabs**

| Tab        | Strip                                                 | Controls at right                                                                                                                  |
| ---------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Layout     | 5 layouts; those needing 2+ screens say so            | Gap for side-by-side and grid; columns for the grid                                                                                                          |
| Canvas     | 5 sizes and Custom                                    | Padding; 1x or 2x output; width and height for Custom                                                                              |
| Frame      | 13 frames, cropped to the top-left corner, never tilted | Title, address, or before/after labels when the frame shows them; corner radius; border ring                                      |
| Background | 7 backgrounds; Custom gradient opens colour fields     | Colours and angle, or dot opacity, when they apply. All settings: grain on/off, amount, frequency, octaves, seed               |
| Tilt       | 4 presets, plus "From spec" when a file has a `quad`   | None                                                                                                                               |
| Shadow     | 4 presets, cropped to a lower corner                   | Strength                                                                                                                           |
| Headline   | 3 positions once there is text                         | Title, subtitle, badge                                                                                                             |

Option names follow the CLI preset names, so a choice is easy to find in a spec file. The sketch's "Browser, slim" and "Browser, tabs" were placeholder names.

**Engine behaviour the Studio must account for** (confirmed with real renders)

- Single and hero-banner draw only the first screen. Adding a second screen switches the layout to side-by-side, and both choices become unavailable while there are two or more. A spec opened in that state keeps its layout and shows "Only the first screen is visible".
- `browser-arc` and `browser-chrome` render identically (`B-016`). Until that is fixed, the strip shows one Browser cell and keeps whichever name an opened spec uses.
- Backgrounds use at most three colours (`B-017`), so the Studio offers two or three. A fourth colour in an opened spec is kept and reported as unused.

**Page states**

| State         | What the user sees                                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty         | The preview area is a large drop target: "Drop a screenshot here", with Choose file, Paste terminal text, Headline only, and Open spec. Strip cells are blank and tabs are disabled |
| First result  | A finished mockup from the default settings, with the Frame tab open                                                                                                              |
| Updating      | The last preview stays at full strength; "Updating" replaces the render time after 300 ms                                                                                         |
| Ready         | Preview, output size, and render time                                                                                                                                             |
| Partial error | The last good preview stays. A message below it names the problem and the fix; the field at fault is marked. Download is disabled until the current settings render               |
| Disconnected  | "The Studio has stopped. Run `shotgraft studio` and reload this page." Settings stay visible, and Save spec still works because it needs no server                                |
| Headline only | No screens: a hero banner. Frame, Tilt, and Shadow are disabled with a reason                                                                                                     |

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

## Phases 2–5

_Placeholders. Each is planned on entry._
