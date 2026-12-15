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

## Macro Blueprint (High-Level Placeholders — Expand Only at Phase Entry)

### Phase 3: Organization (The 3-Layer Build)

- Expand Vertical Feature Slices (`<= 5` code files per slice) and run read-only Consistency Audit before writing `src/` code:
  - Contracts (`src/contracts/`), Security & Path Containment (`src/security/`), OKLCH Palette & 2x Lanczos-3 Homography (`src/engine/`), Clean-Room SVG Bezels & Scene Builder (`src/templates/`), Core Renderer (`renderMockup`, `composeMockup`, `renderHeroBanner`), Stdio MCP Server (`src/mcp/`), CLI & 8-Client Installer (`src/cli/`), and Agent Skill (`skills/shotgraft/SKILL.md`).
- Run append-only Convergence Audit before Phase 3 Checkpoint.

### Phase 4: Polish _(Headless Quality & Output Audit)_

- Audit rendered PNG/SVG outputs across all 12 bezels, dark/light `<picture>` pairs, `3D` homography sharpness, `numOctaves <= 9` grain fidelity, `SKILL.md` routing clarity, and CLI `--help` / `--json` ergonomics.

### Phase 5: Execution (Gate 2 & Release)

- Verify Gate 2 checklist: `pnpm run check`, `gitleaks`, `pnpm audit`, compiled `dist/cli.js` + live stdio MCP smoke tests, `apigraft grade --stdio` (`100 / 100 A+`), GitHub Actions CI workflow (40-char pinned SHAs), and `architecture/maintenance.md` runbook.
