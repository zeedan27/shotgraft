# shotgraft — Maintenance & Operations Runbook

> Operational runbook for `shotgraft` (T1 Production Local-First Programmatic Library, Headless Rendering Engine, CLI, Stdio MCP Server, and Agent Skill).

---

## 1. Canonical Verification Gate & Local/CI Parity

- **`pnpm run check:fast`:** Runs `biome check .` and `tsc --noEmit`. Enforced automatically at turn stop by `.agents/hooks.json` (`typecheck-at-stop`).
- **`pnpm run check`:** Runs `pnpm run check:fast && pnpm run build && pnpm run test` (`biome check .`, `tsc --noEmit`, `tsup` ESM + DTS bundle, `vitest run`).
- **Local / CI Parity:** `.github/workflows/ci.yml` executes the exact `pnpm run check` entrypoint on `ubuntu-latest` with Node `22`, `pnpm` `11.5.1` (`pnpm install --frozen-lockfile`), `permissions: contents: read`, and 40-character commit-SHA-pinned Actions (`actions/checkout`, `pnpm/action-setup`, `actions/setup-node`, `gitleaks/gitleaks-action`).
- **Protected Tooling Configs:** `.agents/hooks.json` (`config-protection`) prevents silent edits to `tsconfig.json`, `biome.json`, `eslint.config.*`, and related checker configs; fix source code rather than weakening thresholds.

---

## 2. Operational Diagnostics, Logging & Client Config Recovery

- **Stdio Transport & Structured Logs:**
  - `shotgraft mcp` reserves `stdout` strictly for MCP JSON-RPC 2.0 frames.
  - Structured JSON logs (`ts`, `level`, `event`, redacted metadata) write exclusively to `stderr`, controlled by `SHOTGRAFT_LOG_LEVEL` (`debug | info | warn | error`, default `warn`).
  - `redactSensitiveText()` scrubs `os.homedir()`, bearer/API key tokens, and query-string secrets before emitting `stderr` logs or `ShotgraftError` envelopes.
- **CLI Exit Code & Error Triage:**
  - `0`: Success.
  - `1` (`FILE_NOT_FOUND`, `RENDER_ERROR`, `INSTALL_ERROR`): Missing input/sidecar, corrupt raster image (`UNSUPPORTED_FORMAT` is exit `2`), or client config write failure.
  - `2` (`VALIDATION_ERROR`, `UNSUPPORTED_FORMAT`): Invalid CLI arguments/flags, invalid `ShotSpec` v1.0 fields (`numOctaves > 9`, non-convex `perspective.quad`), or unsupported image format.
  - `3` (`PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`, `PIXEL_LIMIT_EXCEEDED`): Path traversal / symlink escape / Windows reserved name, `http(s)://` or unsafe SVG (`<!DOCTYPE`, `<script`, `<foreignObject>`, `on*`, external `href`/`url()`), or input `> 25 MB` / `> 64 MP` / output `> 4096×4096`.
- **Recovering Client Configs Modified by `shotgraft install`:**
  - Every non-dry-run mutation of an existing MCP client config (`claude-code`, `claude-desktop`, `cursor`, `vscode`, `gemini-cli`, `codex`, `windsurf`, `cline`) writes a sibling `<configPath>.bak` backup before atomic rename.
  - To restore prior state, move `<configPath>.bak` back over `<configPath>`.

---

## 3. Secret Hygiene, Credential Rotation & Dependency Audits

- **Runtime Secret Posture:** `shotgraft` requires zero runtime API keys or `.env` files (offline air-gapped rendering). `.env*` files (except `.env.example`, which documents non-secret `SHOTGRAFT_STUDIO_PORT` and `SHOTGRAFT_LOG_LEVEL`) are gitignored and never read or committed. `.agents/mcp_config.json` contains zero keys.
- **Secret Scanning:**
  - **Local:** Run `gitleaks detect --source . --verbose` across working tree and full git history before release.
  - **CI:** `.github/workflows/ci.yml` runs `gitleaks/gitleaks-action` (`fetch-depth: 0`, `GITHUB_TOKEN`, `GITLEAKS_ENABLE_COMMENTS="false"`, `GITLEAKS_ENABLE_UPLOAD_ARTIFACT="false"`).
  - _Operational Note:_ If hosted in a **private** GitHub repository, grant `pull-requests: read` on the `gitleaks` job so `gitleaks-action` can list PR commits; GitHub **Organization** repositories additionally require a `GITLEAKS_LICENSE` repository secret.
- **Dependency Security:**
  - CI runs `pnpm audit --prod` on every PR and push to `main`. It skips development dependencies, so it does not cover the React code bundled into the Studio page. Only the full audit below does.
  - Pre-release Gate 2 runs `pnpm audit --audit-level=moderate`. Any accepted dev-only waiver must record owner, rationale, and expiry date in `architecture/decisions.md`.
- **Credential Rotation:**
  - _Maintainer npm publish token:_ Rotate granular npm automation/publish tokens in user-level `~/.npmrc` or GitHub Actions repository secrets (never in workspace `.npmrc`).
  - _Developer global MCP tokens:_ Store and rotate personal MCP tokens solely in user-global config (`~/.gemini/config/mcp_config.json`), never in `.agents/mcp_config.json`.
  - _Exposed secret incident:_ Revoke the exposed credential immediately at the provider, purge the secret from git history, and re-verify `gitleaks detect --source . --verbose` returns `0` leaks.

---

## 4. Release & Post-Publish Rollback Runbook (Deploy Rule)

### Pre-Release Gate 2 Checklist

1. Confirm `git status` is completely clean and `.gitignore` + `package.json` `files` exclude `.env*`, `.tmp/`, `tests/`, `.agents/`, and secrets.
2. Run `pnpm run check` (`0` lint, typecheck, build, or test failures).
3. Run `gitleaks detect --source . --verbose` (`0` leaks across working tree and git history).
4. Run `pnpm audit --audit-level=moderate` (`0` unaddressed High/Critical vulnerabilities).
5. Run `npm pack --dry-run` (and isolated temp-dir `npm pack` extraction test) confirming tarball ships only `dist/`, `assets/fonts/`, `skills/shotgraft/SKILL.md`, `README.md`, and `package.json`.
6. Run compiled `dist/cli.js` positive + negative smoke checks (`presets`, `render`, `hero`, `install --client all --dry-run`, `../escape.png`, `https://example.com/a.png`, missing file) and live `apigraft grade --stdio node --stdio-arg dist/cli.js --stdio-arg mcp --min-score 100` (`100 / 100 A+`, `5` tools, `<= 3,000` tokens).

### Deploy Rule Execution

- Deploy **committed code only**, through Git (`git push` to `main` + green GitHub Actions CI) and user-approved `npm publish --access public` from a clean working tree. Never use local-folder upload tools or publish uncommitted edits.

### Numeric Vs-Baseline Rollback Criteria (Trigger Immediately If)

- `> 0` lint, typecheck, build, or test failures in `pnpm run check` or GitHub Actions CI.
- Warm 2D render latency (`1920×1080`, `perspective.preset = "none"`) exceeds `200 ms` p95, warm 3D homography latency exceeds `500 ms` p95 (`> 1,000 ms` CI ceiling), or non-render CLI cold start (`--help`, `presets`, `install --dry-run`) exceeds `500 ms`.
- Live `shotgraft mcp` score on `apigraft grade --stdio` drops below `100 / 100` (`A+`) or `estimatedTokens` exceeds `3,000`.
- Any security invariant regresses (`PATH_CONTAINMENT_ERROR`, `EXTERNAL_RESOURCE_BLOCKED`, `PIXEL_LIMIT_EXCEEDED`, `numOctaves <= 9`, or `gitleaks` alert).

### Post-Publish Rollback Steps & Post-Deploy State Compatibility

1. **Re-point npm dist-tag:** Run `npm dist-tag add shotgraft@<prev-good-version> latest` and `npm deprecate shotgraft@<bad-version> "Regression detected; use <prev-good-version>"`.
2. **Initial-publish window (`0.1.0`):** If `0.1.0` has no prior version to re-tag, either ship `0.1.1` immediately from `git revert <bad-sha>` (preferred) or run `npm unpublish shotgraft@0.1.0` within the 72-hour npm unpublish window for critical packaging or exposure defects.
3. **Revert & Re-verify:** Run `git revert <bad-sha>` on `main`, pass Gate 2 (`pnpm run check`, `gitleaks`, `apigraft grade`), and publish the verified patch release.
4. **Post-Deploy Data & Config Compatibility:** Existing `.shotspec.json` (`schemaVersion: "1.0"`) sidecars and 8-client MCP configurations (`npx -y shotgraft mcp`) remain backward-compatible across dist-tag rollback or patch bumps with zero user file migration required.

---

## 5. Deferred Layers & Revisit Triggers

Synced 1:1 with `findings.md` (12-Layer Decision Table):

| Layer                       | Cycle 1 Status | Revisit Trigger                                                                            |
| --------------------------- | -------------- | ------------------------------------------------------------------------------------------ |
| 1 Frontend                  | Deferred       | Cycle 2 immediately after Cycle 1 core ships (`Backlog B-001` Visual Web Studio)           |
| 2 APIs & Backend            | Required       | If native/WASM homography acceleration is needed for `> 4K` batch video (`Backlog B-002`)  |
| 3 Database & Storage        | Lite           | If Cycle 2 hosted Studio adds user-saved cloud presets                                     |
| 4 Auth & Permissions        | Lite           | If hosted Studio or remote fetch (`Backlog B-004`) adds auth                               |
| 5 Hosting & Deployment      | Required       | Cycle 2 when deploying static Visual Web Studio to Vercel / GitHub Pages (`Backlog B-001`) |
| 6 Cloud & Compute           | Lite           | If offering hosted render API endpoints (`> 100` req/min)                                  |
| 7 CI/CD & Version Control   | Required       | When adding multi-OS native binary release matrix                                          |
| 8 Security & RLS            | Required       | If multi-tenant hosted Studio adds user storage (RLS)                                      |
| 9 Rate Limiting             | Deferred       | If exposing HTTP API or Cycle 2 `shotgraft studio` local server                            |
| 10 Caching & CDN            | Lite           | When deploying Cycle 2 static Web Studio assets to CDN                                     |
| 11 Load Balancing & Scaling | Deferred       | If deploying hosted multi-worker render service                                            |
| 12 Error Tracking & Logs    | Lite           | If deploying hosted web/API service with Sentry/Datadog                                    |
