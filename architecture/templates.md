# SOP: Clean-Room SVG Bezels, Backgrounds, Grain & Shadows (`src/templates/`)

> **Clean-Room & Determinism Standard:** All SVG templates are hand-written clean-room vector geometry with zero proprietary vendor artwork, zero `Math.random()`, zero outbound URLs (`assertNoExternalResources` + `data:image/` allowlist on embedded image URIs), and mandatory `escapeXml()` on every user-supplied text field (`title`, `url`, `splitLabels`, ANSI terminal lines).

---

## 1. Frame Bezels (`bezels-desktop.ts`, `bezels-terminal-mobile.ts`)

- **13 `FrameStyle` Values:**
  - Desktop/Window (`bezels-desktop.ts`): `none`, `macos-dark`, `macos-light`, `glass`, `browser-arc`, `browser-chrome`, `vscode`, `split-diff`.
  - Terminal/Mobile (`bezels-terminal-mobile.ts`): `terminal-ghostty`, `terminal-macos`, `phone-pro`, `android-pixel`, `tablet`.
- **Unique Clip IDs:** Every slot's `<clipPath>` uses `clip-${escapeXml(input.id)}` so multi-slot layouts (`side-by-side`, `cascade`, `bento-grid`) never collide.
- **Layer Split (`BezelRenderOutput` & `BezelContentBox`):** `BezelRenderOutput` returns `backBody` (outer chassis/titlebar/traffic lights/ANSI text rendered beneath screenshot slots), `frontBody` (optional `headerDivider`, `splitLine` dual-stroke divider, `borderRing`, `sensorCutout` rendered above screenshot slots), and combined `body` (for full standalone SVG). `BezelContentBox` carries `topCornerRadius` and `bottomCornerRadius` so headed frames keep square top edges under the titlebar while rounding bottom corners cleanly. Embedded `<image>` elements use `preserveAspectRatio="xMidYMid meet"` so screenshots are never cropped.
- **Satori-Free Terminal Rendering:** `terminal-ghostty` and `terminal-macos` convert `ansiText` via `parseAnsiToLines()` directly into SVG `<text>`/`<tspan>` lines (`Source Code Pro, monospace`) with XML-escaped text, bold (`font-weight="700"`), dim (`opacity="0.65"`), and italic (`font-style="italic"`).
- **Aspect-Preserving Slot Fitting & Mixed ANSI Fallback (`scene-builder.ts`):** When `SceneSlot.width`/`height` are present, `buildSceneSvgWithMeta()` fits the bezel, fast shadow (with device-matched outer radius), and caption to hug the source image aspect ratio inside the allocated slot rectangle with zero cropping. When a slot provides `ansiText` without `imageDataUri` under a non-terminal `frame.style`, it automatically falls back to `"terminal-ghostty"` so mixed `composeMockup` grids never render blank panels.
- **Empty Browser URL Pill:** `browser-arc` and `browser-chrome` render an empty URL pill when neither `url` nor `title` is given, never an invented address.

---

## 2. Backgrounds, Clamped Grain & Shadows (`backgrounds.ts`)

- **7 `BackgroundPreset` Values:** `auto-mesh`, `obsidian-matte`, `archival-paper`, `dot-grid`, `cosmic-aurora`, `transparent`, `custom-gradient`.
- **`resvg` Grain Panic Guard:** `clampGrainOctaves(numOctaves)` enforces `Math.min(9, Math.max(1, Math.trunc(numOctaves)))` (default `3`, fallback `3` on non-finite input). Grain renders as a `128×128` `<pattern>` with `<feTurbulence type="fractalNoise" stitchTiles="stitch" .../>` so full-canvas rendering stays `< 70 ms` in `@resvg/resvg-js` while remaining 100% browser-portable SVG.
- **4 `ShadowPreset` Values:** `none` (empty defs), `soft`, `studio`, `dramatic` (`<filter>` with `<feDropShadow>` scaled by `shadow.intensity`).

---

## 3. Bundled SIL OFL Font Loader (`fonts.ts`)

- `getBundledFonts()` resolves `assets/fonts/` relative to `import.meta.url` (supporting both `src/templates/` under Vitest/tsx and `dist/` under `tsup`), caches resolved file paths and `ArrayBuffer` slices for:
  - `sans-regular.ttf` (`Inter`, weight `400`, normal)
  - `sans-semibold.ttf` (`Inter`, weight `600`, normal)
  - `mono-regular.ttf` (`Source Code Pro`, weight `400`, normal)
- Fails loudly with `ShotgraftError("RENDER_ERROR", ...)` if any bundled font is missing.

---

## 4. Satori Flexbox Typography Overlay (`typography-overlay.ts`)

- Restricted strictly to optional `ShotSpec.typography` headers, subtitles, badges, and icons.
- Returns `""` without invoking `satori` when no badge, title, subtitle, or `iconDataUri` is present.
- Validates `iconDataUri` via `validateDataImageUri` (`data:image/(png|jpeg|webp|svg+xml);base64,` only; zero external URLs).
- Renders vector `<path` glyphs via `satori` using `getBundledFonts().satoriFonts` (`embedFont: true`).

---

## 5. Browser-Portable Scene Builder (`scene-builder.ts`)

- `buildSceneSvg(sceneInput)` is 100% synchronous and browser-portable (zero `node:fs`, `node:path`, or `satori` imports).
- `buildSceneSvgWithMeta(sceneInput, options?)` supports `layerMode?: "full" | "underlay" | "overlay"` (default `"full"`): `"underlay"` emits background, grain, fast shadow rects, bezel `backBody`, captions, and typography; `"overlay"` emits only non-empty `bezel.frontBody` chrome; `"full"` emits the complete browser-portable SVG.
- Enforces `width` / `height` bounds (`1..4096`, throwing `VALIDATION_ERROR` on non-positive/non-finite and `PIXEL_LIMIT_EXCEEDED` above `4096`), `numOctaves <= 9`, `validateDataImageUri` on `iconDataUri`, and dangerous-SVG / external-URL rejection on `typographySvg`.
- Computes deterministic slot rectangles for all 5 `LayoutKind` values (`single`, `hero-banner`, `side-by-side`, `cascade`, `bento-grid`), composing `background → grain → bezels → typography` in deterministic byte-identical SVG output.
- The `cascade` per-card offset on each axis targets 14% of the usable area, limited by the room left after the 120/100 px minimum card and by 60% of the smallest fitted card (when slots carry `width`/`height`), and is never below the earlier step of 8% of the area capped at 64 px (x) / 48 px (y).
