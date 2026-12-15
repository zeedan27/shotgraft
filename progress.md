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
