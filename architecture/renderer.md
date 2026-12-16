# SOP: Core Headless Rendering Pipeline (`src/renderer/`)

> **Stateless Pure In-Memory Core:** `renderMockup`, `composeMockup`, and `renderHeroBanner` perform zero disk reads or writes (`node:fs` is prohibited in `src/renderer/`). CLI and MCP handlers resolve workspace paths and perform atomic disk I/O at the outer boundary.

---

## 1. Rasterizer (`src/renderer/rasterizer.ts`)

- Wraps `@resvg/resvg-js` (`Resvg`) with mandatory `loadSystemFonts: false` and bundled SIL OFL `fontFiles` from `getBundledFonts()`.
- Enforces `1..4096` output dimension bounds (`VALIDATION_ERROR` on non-positive/non-integer, `PIXEL_LIMIT_EXCEEDED` above `4096`).
- Uses `fitTo: { mode: "width", value: fitToWidth }` when scaling `pixelRatio: 2` Retina outputs so crisp vector geometry and fonts scale cleanly to exact `baseWidth * 2 × baseHeight * 2` pixels.

---

## 2. Headless Pipeline (`src/renderer/pipeline.ts`)

- **Schema & Dimension Guard:** Parses `shotSpec` via `ShotSpecSchema.safeParse` (mapping `> 4096` canvas dimension/pixelRatio violations to `PIXEL_LIMIT_EXCEEDED` via `getShotSpecErrorCode()`), resolves `(baseWidth, baseHeight)` from `CANVAS_DIMENSIONS` or `custom`, and verifies `baseWidth * pixelRatio <= 4096` and `baseHeight * pixelRatio <= 4096`.
- **Input Normalization:** Validates raster buffers against `MAX_INPUT_FILE_BYTES` (`25 MB`) and `MAX_INPUT_PIXELS` (`64 MP`), downscaling oversized inputs inside `(outWidth, outHeight)` (`withoutEnlargement: true`) to base64 `data:image/png;base64,...`. Maps pixel-limit errors to `PIXEL_LIMIT_EXCEEDED` and corrupt/unsupported images to `UNSUPPORTED_FORMAT`.
- **Icon Purity Seam:** Accepts optional `RenderOptions` (`iconSvg`, `iconBuffer`), sanitizing `iconSvg` via `sanitizeSvgContent` before base64 encoding.
- **OKLCH & Satori:** Extracts 3 deterministic `#RRGGBB` stops via `extractOklchPalette` when `background.preset === "auto-mesh"` and `paletteStops` is omitted. Invokes `renderTypographyOverlay` strictly when `spec.typography` has `badge`/`title`/`subtitle` or `iconDataUri` is present.
- **2D vs. 3D Compositing:**
  - `perspective.preset === "none"`: builds canonical browser-portable `svgString` via `buildSceneSvg` and rasterizes via a fast hybrid path: `underlayRgba` (`layerMode: "underlay"` — background, grain, fast shadow rects, bezel `backBody`, captions, typography) → `resolvedSlots` (resized in parallel with `resolvePaletteStops` + pure-JS anti-aliased SDF corner masking for `topCornerRadius`/`bottomCornerRadius`) → optional `frontOverlayRgba` (`layerMode: "overlay"` — pure vector `frontBody`: `headerDivider`, `splitLine`, `borderRing`, `sensorCutout`) composited via `sharp` to meet `<= 200 ms` warm 2D latency.
  - `perspective.preset !== "none"`: rasterizes background + grain at `(outWidth, outHeight)`, rasterizes transparent-background foreground bezel at `warpW = Math.min(outWidth, 512)`, warps via 2x-supersampled Lanczos-3 `warpHomography`, resizes to `(outWidth, outHeight)`, and composites foreground (+ optional typography overlay) onto the background via `sharp`.

---

## 3. README Helpers (`src/renderer/readme-assets.ts`)

- `renderDarkLightPair`: Renders matched `theme: "dark"` and `theme: "light"` assets (pairing `macos-dark` / `macos-light` when `frame.style` is omitted or one of `macos-dark`/`macos-light`) and generates GitHub `<picture>` Markdown (`prefers-color-scheme: dark` and `light`) with XML-escaped attributes.
- `generatePictureMarkdown`: Pure helper returning `<picture>` Markdown with `prefers-color-scheme: dark` and `light` `<source>` elements.
- `canonicalizeShotSpecJson`: Recursively sorts object keys lexicographically and formats with 2-space indent + trailing newline for byte-identical `.shotspec.json` sidecars.
