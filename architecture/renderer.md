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
- **Input Normalization:** Validates raster buffers against `MAX_INPUT_FILE_BYTES` (`25 MB`) and `MAX_INPUT_PIXELS` (`64 MP`), downscaling oversized inputs inside `(outWidth, outHeight)` (`withoutEnlargement: true`) to base64 `data:image/png;base64,...`, and forwards resolved `(width, height)` on each `SceneSlot` for aspect-preserving bezel fitting. Maps pixel-limit errors to `PIXEL_LIMIT_EXCEEDED` and corrupt/unsupported images to `UNSUPPORTED_FORMAT`. An image can pass the header check and still fail to decode later, so slot decoding maps its errors the same way. Slot decoding runs alongside other steps, so its rejection must always have a handler: an unhandled one ends the Studio or MCP process.
- **Icon Purity Seam:** Accepts optional `RenderOptions` (`iconSvg`, `iconBuffer`), sanitizing `iconSvg` via `sanitizeSvgContent` before base64 encoding.
- **OKLCH & Satori:** Extracts 3 deterministic `#RRGGBB` stops via `extractOklchPalette` when `background.preset === "auto-mesh"` and `paletteStops` is omitted. Invokes `renderTypographyOverlay` strictly when `spec.typography` has `badge`/`title`/`subtitle` or `iconDataUri` is present.
- **2D vs. 3D Compositing & Bounded Grain-Tile Cache:**
  - `getGrainTileRgba` caches `128×128` RGBA `<feTurbulence>` grain tiles in-process (`MAX_GRAIN_CACHE_ENTRIES = 32`, FIFO eviction, `clampGrainOctaves` `1..9`). Both the 2D fast path and 3D homography path disable inline `<feTurbulence>` during rasterization and composite the cached `128×128` tile via `sharp` `{ tile: true }`, while canonical `svgString` keeps inline `<pattern>` grain for browser portability.
  - `perspective.preset === "none"`: builds canonical browser-portable `svgString` via `buildSceneSvg` and rasterizes via a fast hybrid path: `underlayRgba` (`layerMode: "underlay"` — background, fast shadow rects, bezel `backBody`, captions, typography) → `grainTile` (`{ tile: true }`) → `resolvedSlots` (resized with zero-crop `fit: "fill"` onto aspect-fitted `contentBox` + pure-JS anti-aliased SDF corner masking for `topCornerRadius`/`bottomCornerRadius`) → optional `frontOverlayRgba` (`layerMode: "overlay"` — pure vector `frontBody`: `headerDivider`, `splitLine`, `borderRing`, `sensorCutout`) composited via `sharp` to meet `<= 200 ms` warm 2D latency.
  - `perspective.preset !== "none"`: rasterizes background at `(outWidth, outHeight)`, composites the transparent-background foreground bezel at native `warpW = Math.min(outWidth, 1600)` (using the fast hybrid `sharp` path when `fastOverlayMeta` is available and `warpW === outWidth` so `@resvg/resvg-js` never decodes a giant base64 PNG), warps via `warpHomography` (`kernel: "lanczos2", supersample: 1` for `warpW >= 1000`, `kernel: "lanczos3", supersample: 2` below `1000`), skips resizing when `warped.width === outWidth && warped.height === outHeight`, and composites `grainTile` (`{ tile: true }`) + foreground (+ optional typography overlay) onto the background via `sharp`.

---

## 3. README Helpers (`src/renderer/readme-assets.ts`)

- `renderDarkLightPair`: Renders matched `theme: "dark"` and `theme: "light"` assets (pairing `macos-dark` / `macos-light` when `frame.style` is omitted or one of `macos-dark`/`macos-light`) and generates GitHub `<picture>` Markdown (`prefers-color-scheme: dark` and `light`) with XML-escaped attributes.
- `generatePictureMarkdown`: Pure helper returning `<picture>` Markdown with `prefers-color-scheme: dark` and `light` `<source>` elements.
- `canonicalizeShotSpecJson`: Recursively sorts object keys lexicographically and formats with 2-space indent + trailing newline for byte-identical `.shotspec.json` sidecars.
