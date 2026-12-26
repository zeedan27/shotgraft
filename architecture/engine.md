# SOP: Rendering Math Engine (`src/engine/`)

> **Purity & Determinism Rule:** Every module in `src/engine/` is deterministic (zero `Math.random()`, zero filesystem I/O, zero network I/O) and operates purely on in-memory buffers/strings.

---

## 1. Perceptual OKLCH Palette Extractor (`src/engine/oklch-palette.ts`)

- **Input Bounds:** Decodes images via `sharp(imageBuffer, { limitInputPixels: 67_108_864 })` (`64 MP`), downsampling deterministically to `64×64` raw RGBA (`4,096` pixels) for sub-10ms clustering.
- **Error Mapping:**
  - Invalid `stopCount` (not `2 | 3 | 4`) → `ShotgraftError("VALIDATION_ERROR")` (exit `2`).
  - Input exceeding `67,108,864` pixels → `ShotgraftError("PIXEL_LIMIT_EXCEEDED")` (exit `3`).
  - Corrupt or unsupported image buffer → `ShotgraftError("UNSUPPORTED_FORMAT")` (exit `2`).
- **Color Math:** Bjorn Ottosson sRGB ↔ linear RGB ↔ OKLab ↔ OKLCH conversions with gamut clamping (`[0, 255]`).
- **Clustering:** Deterministic `mulberry32(42)` `k-means++` in perceptual OKLab space (ignoring transparent pixels `alpha < 16`), sorted by lightness `L` ascending. Solid-color or fully transparent inputs fall back cleanly to harmonious `#rrggbb` stops without throwing.

---

## 2. 2x-Supersampled Lanczos-3 Homography (`src/engine/homography.ts`)

- **Quad Validation:** Rejects non-convex or collinear/degenerate quads (`|cross| <= 1e-6`) via `isValidConvexQuad`, throwing `ShotgraftError("VALIDATION_ERROR")`.
- **Inverse DLT Solver:** Solves the `8×8` linear system mapping destination pixel coordinates `(x', y')` back to source coordinates `(x, y)` using Gaussian elimination with partial pivoting (`|pivot| > 1e-9`).
- **Resampling Kernel:** Optional `kernel?: "lanczos3" | "lanczos2"` (default `"lanczos3"`) with precomputed normalized weight LUTs (`Float32Array`, `1024` bins × `6` weights for Lanczos-3 and `1024` bins × `4` weights for Lanczos-2), exact `O(w * h)` 2D prefix-sum opaque-neighborhood mask when `supersample === 1` so fully opaque interior footprints take an unrolled alpha-free fast path while edge footprints and `supersample === 2` fall back to premultiplied-alpha accumulation to prevent dark border fringes, incremental scanline homography coordinates, and configurable subpixel supersampling (`supersample: 1 | 2`, default `2`).
- **AABB Optimization:** Computes the destination quad's tight axis-aligned bounding box so pixels outside the quad stay transparent (`rgba = 0,0,0,0`) without kernel evaluation.

---

## 3. ANSI SGR Parser (`src/engine/ansi-parser.ts`)

- **Length Cap:** Rejects `ansiText.length > 32_768` with `ShotgraftError("VALIDATION_ERROR")`.
- **Supported Sequences:** SGR reset (`0`), bold (`1`), dim (`2`), italic (`3`), normal intensity (`22`), not-italic (`23`), 16-color foreground (`30–37`, `90–97`, `39`), xterm 256-color (`38;5;n`), and 24-bit truecolor (`38;2;r;g;b`).
- **Sanitization:** Strips OSC sequences (`\x1b]...\x07` / `\x1b]...\x1b\\`), non-SGR CSI sequences, and raw ASCII control characters (`\x00–\x08`, `\x0b–\x1f`, `\x7f`).
