# SOP: Clean-Room SVG Bezels, Backgrounds, Grain & Shadows (`src/templates/`)

> **Clean-Room & Determinism Standard:** All SVG templates are hand-written clean-room vector geometry with zero proprietary vendor artwork, zero `Math.random()`, zero outbound URLs (`assertNoExternalResources` + `data:image/` allowlist on embedded image URIs), and mandatory `escapeXml()` on every user-supplied text field (`title`, `url`, `splitLabels`, ANSI terminal lines).

---

## 1. Frame Bezels (`bezels-desktop.ts`, `bezels-terminal-mobile.ts`)

- **13 `FrameStyle` Values:**
  - Desktop/Window (`bezels-desktop.ts`): `none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `vscode`, `split-diff`.
  - Terminal/Mobile (`bezels-terminal-mobile.ts`): `terminal-ghostty`, `terminal-macos`, `phone-pro`, `android-pixel`, `tablet`.
- **Unique Clip IDs:** Every slot's `<clipPath>` uses `clip-${escapeXml(input.id)}` so multi-slot layouts (`side-by-side`, `cascade`, `bento-grid`) never collide.
- **Satori-Free Terminal Rendering:** `terminal-ghostty` and `terminal-macos` convert `ansiText` via `parseAnsiToLines()` directly into SVG `<text>`/`<tspan>` lines (`Source Code Pro, monospace`) with XML-escaped text, bold (`font-weight="700"`), dim (`opacity="0.65"`), and italic (`font-style="italic"`).

---

## 2. Backgrounds, Clamped Grain & Shadows (`backgrounds.ts`)

- **7 `BackgroundPreset` Values:** `auto-mesh`, `obsidian-matte`, `archival-paper`, `dot-grid`, `cosmic-aurora`, `transparent`, `custom-gradient`.
- **`resvg` Grain Panic Guard:** `clampGrainOctaves(numOctaves)` enforces `Math.min(9, Math.max(1, Math.trunc(numOctaves)))` (default `3`, fallback `3` on non-finite input). Grain renders as a `128×128` `<pattern>` with `<feTurbulence type="fractalNoise" stitchTiles="stitch" .../>` so full-canvas rendering stays `< 70 ms` in `@resvg/resvg-js` while remaining 100% browser-portable SVG.
- **4 `ShadowPreset` Values:** `none` (empty defs), `soft`, `studio`, `dramatic` (`<filter>` with `<feDropShadow>` scaled by `shadow.intensity`).
