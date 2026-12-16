# SOP: Agent Skill (`skills/shotgraft/SKILL.md`) & Compiled-Binary E2E Suite

> **Boundary Contract:** `skills/shotgraft/SKILL.md` is shipped inside the `shotgraft` npm package (`package.json` `"files": ["dist", "assets", "skills"]`) and documents the exact 5 MCP tools, 5 CLI subcommands, preset families, GitHub `<picture>` dark/light pattern, and deterministic security invariants. `tests/e2e-integration.test.ts` verifies the compiled `dist/cli.js` and `dist/index.js` artifacts end-to-end.

---

## 1. Packaged Agent Skill (`skills/shotgraft/SKILL.md`)

- **Frontmatter:** Must include `name: shotgraft` and a concise `description` covering screenshot framing, ANSI terminal cards, README hero banners, Bento grids, dark/light `<picture>` assets, CLI, and MCP.
- **Exact Tool & CLI Surface:**
  - **5 MCP Tools:** `frame_screenshot`, `create_hero_banner`, `compose_layout`, `beautify_readme`, `list_presets`.
  - **5 CLI Subcommands:** `render`, `hero`, `presets`, `mcp`, `install` (with `--json` `CliJsonEnvelope` and exit codes `0`, `1`, `2`, `3`).
- **Dark/Light README Pattern:** `<picture>` with `<source media="(prefers-color-scheme: dark)" srcset="...">`, `<source media="(prefers-color-scheme: light)" srcset="...">`, and `<img alt="..." src="...">`.
- **Security & Determinism Invariants:** Zero outbound network I/O (`EXTERNAL_RESOURCE_BLOCKED`), strict workspace path containment (`PATH_CONTAINMENT_ERROR`), `numOctaves <= 9` (`VALIDATION_ERROR`), bundled SIL OFL fonts (`loadSystemFonts: false`), and deterministic `.shotspec.json` sidecar replay.

---

## 2. Compiled-Binary E2E Contract (`tests/e2e-integration.test.ts`)

1. **Cold Start:** `node dist/cli.js --help`, `presets --json`, and `install --client all --dry-run --json` exit `0` within `<= 500 ms` locally (`<= 1000 ms` CI ceiling).
2. **Render & Hero Flows:** Compiled `dist/cli.js render` (`--sidecar`, sidecar replay, `--dark-light` `<picture>` output) and `hero` (`1600×500` PNG) produce valid PNGs (`89504e47`) and `.shotspec.json` sidecars.
3. **Live Stdio MCP Roundtrip:** `StdioClientTransport` spawning `node dist/cli.js mcp --workspace <tmpDir>` lists 5 `G01`–`G16`-compliant tools (`< 3000` tokens, zero `anyOf`, `readOnlyHint: true` on `list_presets`), executes `list_presets` & `frame_screenshot`, and rejects `../escape.png` with `isError: true` + `PATH_CONTAINMENT_ERROR`.
4. **Live Negative-Path CLI + `stderr` Proof:** `node dist/cli.js render ../escape.png --out out.png --json` exits `3`, emits `{ ok: false, error: { code: "PATH_CONTAINMENT_ERROR" } }` on `stdout`, and logs structured JSON (`level: "error"`, `event: "cli_error"`, `code: "PATH_CONTAINMENT_ERROR"`) on `stderr` without raw `os.homedir()` leakage.
5. **Compiled ESM Library:** Importing `dist/index.js` exposes `listPresets()` and `renderHeroBanner()` returning valid PNG buffers.
