# SOP: Security Boundary — Path Containment, Input/SVG Guard & Atomic Disk I/O (`src/security/`)

> **Authoritative Boundary:** Every workspace path, file read/write, `.shotspec.json` sidecar read, and local SVG icon passes through `src/security/` before touching disk or entering `src/templates/` / `src/renderer/`.

---

## 1. Portable Path Containment (`src/security/path-containment.ts`)

`resolveContainedPath(workspaceRoot, targetPath, options?)` enforces fail-closed workspace containment on all platforms (`win32`, `darwin`, `linux`):

1. **External URL Rejection (First Check):** Any `targetPath` matching `^\s*(https?|ftp|file)://` (case-insensitive) throws `ShotgraftError("EXTERNAL_RESOURCE_BLOCKED")` (exit `3`) before any filesystem call.
2. **Lexical & Platform-Unsafe Segment Rejection (`PATH_CONTAINMENT_ERROR`, exit `3`):**
   - Reject empty/whitespace-only strings, NUL bytes (`\0`), and ASCII control characters (`0x00–0x1F`).
   - Reject absolute paths (`path.isAbsolute`, leading `/`, `\`, UNC `\\`, or Windows drive letters `C:`).
   - Split on `/` and `\`, rejecting any segment that is `..`, contains `:`, ends with `.` or ` ` (excluding `.` itself), or has a base name (before first `.`) matching Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, case-insensitive).
   - Reject resolving to `workspaceRoot` itself unless `options.allowRoot === true`.
3. **Canonical `realpathSync` Ancestor Containment:**
   - Resolve `canonicalRoot = fs.realpathSync(workspaceRoot)`.
   - Walk upward from the resolved target path until the deepest existing ancestor is found, call `fs.realpathSync(ancestor)`, append the remaining relative tail, and verify `path.relative(canonicalRoot, canonicalTarget)` is non-empty (unless `allowRoot`), not `..`, does not start with `..${path.sep}` / `../`, and is not absolute.

---

## 2. Input & SVG Sanitizer (`src/security/input-guard.ts`)

- **Size Ceiling:** `MAX_INPUT_FILE_BYTES = 25 * 1024 * 1024` (`25 MB`). Exceeding this throws `ShotgraftError("PIXEL_LIMIT_EXCEEDED")` (exit `3`).
- **External Resource & SVG Sanitization (`EXTERNAL_RESOURCE_BLOCKED`, exit `3`):**
  - `assertNoExternalResources(value)` blocks `http://`, `https://`, `ftp://`, `file://`.
  - `sanitizeSvgContent(svgText)` requires an `<svg` root element (otherwise `UNSUPPORTED_FORMAT`, exit `2`), decodes XML numeric entities, CSS hex escapes, and non-hex CSS character escapes (`\([^\r\n\f0-9a-fA-F])`) before inspection, and rejects `<!DOCTYPE`, `<!ENTITY`, `<script`, `<foreignObject`, `on*=` event attributes, `javascript:` URIs, `@import`, `attributeName` targeting `href`/`xlink:href` (even when preceded by quoted attributes containing `>`), and external `href` / `xlink:href` / `url(...)` references.
- **XML Escaping:** `escapeXml(text)` deterministically escapes `&`, `<`, `>`, `"`, and `'`.

---

## 3. Atomic Disk I/O & Untrusted Sidecars (`src/security/atomic-fs.ts`)

- `writeFileAtomic(targetPath, data)` ensures parent directories exist (`fs.mkdirSync(..., { recursive: true })`), writes to a sibling `.shotgraft-tmp-<hex>` file with `mode: 0o600`, and atomically renames (`fs.renameSync`) to `targetPath`. Any failure cleans up the temp file in `finally`, leaving any prior target file untouched.
- `readContainedFile(workspaceRoot, relPath, maxBytes?)` resolves via `resolveContainedPath`, checks `fs.statSync` (missing file → `FILE_NOT_FOUND` exit `1`; directory → `VALIDATION_ERROR` exit `2`; size > `maxBytes` → `PIXEL_LIMIT_EXCEEDED` exit `3`), and reads bytes.
- `readShotSpecSidecar(workspaceRoot, relPath)` reads the file as untrusted input, parses JSON, and validates through `ShotSpecSchema.safeParse`, failing loudly with `VALIDATION_ERROR` (exit `2`) on malformed JSON or schema violations.

---

## 4. Local Studio Server

Host, Origin, and token checks live in `src/studio/server/`, not here. Their rules are in `architecture/studio.md` §2.
