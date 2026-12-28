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
- [x] Draft the Studio HTTP and CLI contract (`architecture/schemas.md` §6, marked Proposed)
- [x] Draft `ADR-008` (Proposed)
- [ ] **Phase 1A Checkpoint — STOP:** user confirms scope, stack, dependencies, and contract

### Delta Subphase 1B: Design & UI Specification

_Planned only after the 1A checkpoint is approved._

### Gate 1 Approval (Hard Stop)

- [ ] 1A and 1B locked; no `src/studio/` code before this passes

---

## Phases 2–5

_Placeholders. Each is planned on entry._
