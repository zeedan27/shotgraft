# SOP: Canonical Contracts, Envelopes & MCP Tool Schemas (`src/contracts/`)

> **Authoritative Owner:** `src/contracts/` owns all Zod v4 schemas, inferred TypeScript types, error envelopes, `stderr`-only structured logging, and MCP tool definitions. Downstream modules (`security`, `engine`, `templates`, `renderer`, `mcp`, `cli`, `install`) MUST import types via `import type` from `src/contracts/`. Hand-written duplicate contract types and `as unknown as` casts are prohibited.

---

## 1. `ShotSpec` v1.0 Invariants (`src/contracts/shot-spec.ts`)

1. **Nested Defaults (`zod` v4):** Nested object sub-schemas use `.prefault({})` so omitting any sub-object (or passing `{}`) populates all inner defaults deterministically.
2. **Grain Panic Guard:** `grain.numOctaves` MUST be an integer in `1..9` (`VALIDATION_ERROR` at schema boundary).
3. **Canvas Bounds:**
   - Preset dimensions: `readme-hero` (`1600×500`), `readme-preview` (`1600×900`), `og-card` (`1200×630`), `bento-2x2` (`1600×1000`), `social-x` (`1600×900`).
   - `canvas.preset === "custom"` requires explicit integer `width` (`320..4096`) and `height` (`200..4096`).
   - Resolved `(width * pixelRatio <= 4096) && (height * pixelRatio <= 4096)` for all presets and custom sizes; `getShotSpecErrorCode()` classifies `> 4096` canvas schema issues as `PIXEL_LIMIT_EXCEEDED` (exit `3`) rather than `VALIDATION_ERROR`.
4. **Perspective Quad:** `perspective.quad` (4 points in `[0, 1] × [0, 1]`) MUST be strictly convex with all 4 consecutive edge cross-products sharing the same non-zero sign (`|cross| > 1e-6`), rejecting self-intersecting bowties, concave darts, and collinear/degenerate quads.
5. **Sidecar Inputs:** `inputs` (when present) has `1..4` items; `kind: "image"` requires non-empty `path`, and `kind: "ansi-text"` requires `text` (`<= 32,768` chars).

---

## 2. Error Envelopes, Exit Codes & `stderr` Logger (`src/contracts/envelopes.ts`)

| `ShotgraftErrorCode`        | Exit Code | Meaning                                                     |
| --------------------------- | --------- | ----------------------------------------------------------- |
| `FILE_NOT_FOUND`            | `1`       | Missing input file or directory                             |
| `RENDER_ERROR`              | `1`       | SVG/PNG rasterization or pipeline failure                   |
| `INSTALL_ERROR`             | `1`       | MCP client config write/patch failure                       |
| `STUDIO_ERROR`              | `1`       | Studio server cannot start, or refuses a request            |
| `VALIDATION_ERROR`          | `2`       | Invalid `ShotSpec`, CLI flag, or MCP arguments              |
| `UNSUPPORTED_FORMAT`        | `2`       | Unreadable or unsupported image format                      |
| `PATH_CONTAINMENT_ERROR`    | `3`       | Path traversal, symlink escape, or Windows-unsafe name      |
| `EXTERNAL_RESOURCE_BLOCKED` | `3`       | Blocked `http(s)://`, XXE, `<script>`, or `<foreignObject>` |
| `PIXEL_LIMIT_EXCEEDED`      | `3`       | Input `> 25 MB`, `> 64 MP`, or output `> 4096×4096`         |

- **JSON Envelope:** `{ ok: true, data }` | `{ ok: false, error: { code, message, details? } }`.
- **Logging Boundary:** `logStderr(level, event, fields?, sink?)` writes single-line JSON exclusively to `stderr` (never `stdout`), gated by `SHOTGRAFT_LOG_LEVEL` (`"error" | "warn" | "info" | "debug"`, default `"warn"`), and redacts home-directory paths (`USERPROFILE`/`HOME`), secret-like tokens (`sk-`, `ghp_`, `gho_`, `Bearer ...`), and query-string secrets (`token`, `api_key`, `apikey`, `secret`, `password`, `access_token`).

---

## 3. MCP Tool Contracts (`src/contracts/mcp-tools.ts`)

Every registered tool MUST satisfy `apigraft grade` rules `G01`–`G16`:

- Exactly `5` tools (`frame_screenshot`, `create_hero_banner`, `compose_layout`, `beautify_readme`, `list_presets`), total `tools/list` schema `< 3,000` estimated tokens.
- Tool names match `^[a-z][a-z0-9_]{1,63}$`; descriptions `30..250` chars.
- Zero `anyOf` unions; every parameter has explicit JSON Schema `type` and non-empty `description` without prose-enum phrasing (`"one of"`, `"allowed values"`, `"options:"`, `"e.g."`, or `a | b`).
- `frame_screenshot` keeps `inputPath` and `ansiText` as flat optional string parameters and validates at-least-one-present in the handler.
- `list_presets` sets `annotations.readOnlyHint: true`; the 4 write tools set `readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false`.
