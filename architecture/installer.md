# SOP: Safe 8-Client MCP Installer (`src/install/`, `shotgraft install`)

> **Boundary Contract:** `shotgraft install` registers `shotgraft` in up to 8 local MCP client configs (`json` or `toml`) with strict input validation, `.bak` backups before mutating existing files, atomic temp-file writes (`writeFileAtomic()`), zero disk mutation on `--dry-run` or error, and strict idempotency (`changed: false` on repeat identical runs).

---

## 1. Supported MCP Clients (`src/install/clients.ts`)

| Client           | Format | Root Key                    | Config Path Resolution                                                                                                                                                                                                                                                                                                           |
| ---------------- | ------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `claude-code`    | `json` | `mcpServers`                | `<home>/.claude.json`                                                                                                                                                                                                                                                                                                            |
| `claude-desktop` | `json` | `mcpServers`                | darwin: `<home>/Library/Application Support/Claude/claude_desktop_config.json`; win32: `<appData>/Claude/claude_desktop_config.json`; linux: `<xdg>/Claude/claude_desktop_config.json`                                                                                                                                           |
| `cursor`         | `json` | `mcpServers`                | `<home>/.cursor/mcp.json`                                                                                                                                                                                                                                                                                                        |
| `vscode`         | `json` | `servers` (`type: "stdio"`) | darwin: `<home>/Library/Application Support/Code/User/mcp.json`; win32: `<appData>/Code/User/mcp.json`; linux: `<xdg>/Code/User/mcp.json`                                                                                                                                                                                        |
| `gemini-cli`     | `json` | `mcpServers`                | `<home>/.gemini/settings.json`                                                                                                                                                                                                                                                                                                   |
| `codex`          | `toml` | `mcp_servers`               | `<home>/.codex/config.toml`                                                                                                                                                                                                                                                                                                      |
| `windsurf`       | `json` | `mcpServers`                | `<home>/.codeium/windsurf/mcp_config.json`                                                                                                                                                                                                                                                                                       |
| `cline`          | `json` | `mcpServers`                | darwin: `<home>/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`; win32: `<appData>/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`; linux: `<xdg>/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json` |

- When `homeDir` is explicitly provided (e.g. isolated test homes), `appDataDir` defaults to `<homeDir>/AppData/Roaming` and `xdgConfigHome` defaults to `<homeDir>/.config` without reading host `APPDATA` / `XDG_CONFIG_HOME`.

---

## 2. Security & Integrity Invariants (`src/install/config-patcher.ts`, `src/install/installer.ts`)

- **Server Name Guard:** Rejects control characters (`[\x00-\x1f\x7f]`), `FORBIDDEN_NAMES` (`__proto__`, `constructor`, `prototype`, `toString`, `valueOf`, case-insensitive), and any string not matching `SERVER_NAME_REGEX` (`^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$`) with `ShotgraftError("VALIDATION_ERROR")` (exit `2`).
- **Command & Args Guard:** Rejects empty/whitespace-only `command`, `command.length > 256`, and control characters (`[\x00-\x1f\x7f]`) in `command` or any `args` element with `VALIDATION_ERROR`.
- **TOML Injection & Escaping:** `escapeTomlString()` escapes `\` → `\\` and `"` → `\"` after control-char rejection; section matching and `hasConflictingTomlKey()` parse quoted TOML key segments identically to table headers while preserving sibling tables, subtables, comments (`# ...`), and blank lines.
- **Backup & Atomic Write:** Before mutating an existing config file, writes `<configPath>.bak` containing the exact prior bytes via `writeFileAtomic()`, then writes `<configPath>` via `writeFileAtomic()`.
- **Fail-Closed & Dry Run:** Malformed existing JSON, non-object JSON roots, or directory targets fail with `ShotgraftError("INSTALL_ERROR")` (exit `1`) without touching disk. `--dry-run` returns `{ changed, preview }` without creating directories, `.bak` files, or config files.
