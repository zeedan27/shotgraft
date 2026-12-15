# shotgraft — Maintenance & Operations Runbook

> **Status:** Phase 0 Template — Operational runbooks, release steps, rollback criteria, and deferred-layer revisit triggers will be populated across Phases 1A–5.

---

## 1. Canonical Verification Gate

- `pnpm run check:fast` — Fast lint + typecheck gate (to be finalized in Subphase 1A / Phase 2).
- `pnpm run check` — Full local & CI gate (`check:fast` + test suite + build).

## 2. Secret & Dependency Hygiene

- `.env*` files (except `.env.example`) are gitignored and never read, printed, or committed.
- CI runs `gitleaks` and `pnpm run check` on PRs and `main` with pinned 40-char Action SHAs.

## 3. Release & Rollback Procedure

- _(To be completed in Phase 5 before Gate 2.)_

## 4. Deferred Layers & Revisit Triggers

- _(Synced with `findings.md` 12-Layer Decision Table in Subphase 1A.)_
