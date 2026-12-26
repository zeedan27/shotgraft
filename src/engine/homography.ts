import { ShotgraftError } from "../contracts/envelopes.js";
import {
	isValidConvexQuad,
	type PerspectivePreset,
	type PerspectiveQuad,
} from "../contracts/shot-spec.js";

export const PERSPECTIVE_QUADS: Record<
	Exclude<PerspectivePreset, "none">,
	PerspectiveQuad
> = {
	"tilt-left": [
		[0.06, 0.04],
		[0.95, 0.1],
		[0.95, 0.9],
		[0.06, 0.96],
	],
	"tilt-right": [
		[0.05, 0.1],
		[0.94, 0.04],
		[0.94, 0.96],
		[0.05, 0.9],
	],
	"isometric-float": [
		[0.12, 0.08],
		[0.92, 0.04],
		[0.88, 0.92],
		[0.08, 0.96],
	],
};

export interface WarpHomographyOptions {
	supersample?: 1 | 2;
	kernel?: "lanczos3" | "lanczos2";
}

export interface WarpHomographyResult {
	data: Buffer;
	width: number;
	height: number;
}

const LANCZOS_A = 3;
const WEIGHT_BINS = 1024;
const INV_255 = 1 / 255;

function lanczosValue(x: number, a: number): number {
	const absX = x < 0 ? -x : x;
	if (absX === 0) return 1;
	if (absX >= a) return 0;
	const piX = Math.PI * absX;
	const piXOverA = piX / a;
	return (Math.sin(piX) / piX) * (Math.sin(piXOverA) / piXOverA);
}

function buildNormalizedLanczos3Table(): Float32Array {
	const table = new Float32Array((WEIGHT_BINS + 1) * 6);
	for (let b = 0; b <= WEIGHT_BINS; b++) {
		const f = b / WEIGHT_BINS;
		const w0 = lanczosValue(f + 2, 3);
		const w1 = lanczosValue(f + 1, 3);
		const w2 = lanczosValue(f, 3);
		const w3 = lanczosValue(f - 1, 3);
		const w4 = lanczosValue(f - 2, 3);
		const w5 = lanczosValue(f - 3, 3);
		const sum = w0 + w1 + w2 + w3 + w4 + w5;
		const inv = sum !== 0 ? 1 / sum : 1;
		const o = b * 6;
		table[o] = w0 * inv;
		table[o + 1] = w1 * inv;
		table[o + 2] = w2 * inv;
		table[o + 3] = w3 * inv;
		table[o + 4] = w4 * inv;
		table[o + 5] = w5 * inv;
	}
	return table;
}

function buildNormalizedLanczos2Table(): Float32Array {
	const table = new Float32Array((WEIGHT_BINS + 1) * 4);
	for (let b = 0; b <= WEIGHT_BINS; b++) {
		const f = b / WEIGHT_BINS;
		const w0 = lanczosValue(f + 1, 2);
		const w1 = lanczosValue(f, 2);
		const w2 = lanczosValue(f - 1, 2);
		const w3 = lanczosValue(f - 2, 2);
		const sum = w0 + w1 + w2 + w3;
		const inv = sum !== 0 ? 1 / sum : 1;
		const o = b * 4;
		table[o] = w0 * inv;
		table[o + 1] = w1 * inv;
		table[o + 2] = w2 * inv;
		table[o + 3] = w3 * inv;
	}
	return table;
}

const LANCZOS3_WEIGHTS = buildNormalizedLanczos3Table();
const LANCZOS2_WEIGHTS = buildNormalizedLanczos2Table();

/**
 * Solves 8x8 linear system A * x = b via Gaussian elimination with partial pivoting
 * to map destination pixel coordinates (x', y') -> source pixel coordinates (x, y).
 */
export function solveInverseHomographyMatrix(
	srcCorners: readonly [number, number][],
	dstCorners: readonly [number, number][],
): Float64Array {
	const A: number[][] = [];
	const b: number[] = [];

	for (let i = 0; i < 4; i++) {
		const dstPt = dstCorners[i];
		const srcPt = srcCorners[i];
		if (!dstPt || !srcPt) {
			throw new ShotgraftError("VALIDATION_ERROR", "Invalid quad corner");
		}
		const [dx, dy] = dstPt;
		const [sx, sy] = srcPt;

		A.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]);
		b.push(sx);

		A.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]);
		b.push(sy);
	}

	const n = 8;
	for (let col = 0; col < n; col++) {
		let maxRow = col;
		let maxVal = Math.abs(A[col]?.[col] ?? 0);
		for (let row = col + 1; row < n; row++) {
			const v = Math.abs(A[row]?.[col] ?? 0);
			if (v > maxVal) {
				maxVal = v;
				maxRow = row;
			}
		}

		if (maxVal <= 1e-9) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				"Degenerate perspective quad cannot be inverted",
			);
		}

		if (maxRow !== col) {
			const tmpRow = A[col];
			const swapRow = A[maxRow];
			if (tmpRow && swapRow) {
				A[col] = swapRow;
				A[maxRow] = tmpRow;
			}
			const tmpB = b[col] ?? 0;
			b[col] = b[maxRow] ?? 0;
			b[maxRow] = tmpB;
		}

		const pivotRow = A[col];
		const pivotVal = pivotRow?.[col] ?? 0;
		const bCol = b[col] ?? 0;
		if (!pivotRow) continue;

		for (let row = col + 1; row < n; row++) {
			const targetRow = A[row];
			if (!targetRow) continue;
			const factor = (targetRow[col] ?? 0) / pivotVal;
			if (factor === 0) continue;
			for (let k = col; k < n; k++) {
				targetRow[k] = (targetRow[k] ?? 0) - factor * (pivotRow[k] ?? 0);
			}
			b[row] = (b[row] ?? 0) - factor * bCol;
		}
	}

	const h = new Float64Array(9);
	for (let row = n - 1; row >= 0; row--) {
		let sum = b[row] ?? 0;
		const r = A[row];
		if (!r) continue;
		for (let k = row + 1; k < n; k++) {
			sum -= (r[k] ?? 0) * (h[k] ?? 0);
		}
		h[row] = sum / (r[row] ?? 1);
	}
	h[8] = 1;
	return h;
}

function buildNonOpaqueIntegral(
	src: Uint8Array,
	width: number,
	height: number,
): Int32Array {
	const stride = width + 1;
	const integral = new Int32Array((height + 1) * stride);
	for (let y = 0; y < height; y++) {
		let rowSum = 0;
		const srcRow = y * width * 4;
		const prevRow = y * stride;
		const currRow = (y + 1) * stride;
		for (let x = 0; x < width; x++) {
			if (src[srcRow + x * 4 + 3] !== 255) {
				rowSum++;
			}
			integral[currRow + x + 1] = (integral[prevRow + x + 1] ?? 0) + rowSum;
		}
	}
	return integral;
}

function isRectAllOpaque(
	integral: Int32Array,
	stride: number,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
): boolean {
	const br = integral[(y1 + 1) * stride + (x1 + 1)] ?? 0;
	const bl = integral[(y1 + 1) * stride + x0] ?? 0;
	const tr = integral[y0 * stride + (x1 + 1)] ?? 0;
	const tl = integral[y0 * stride + x0] ?? 0;
	return br - bl - tr + tl === 0;
}

function samplePremultipliedInto(
	src: Uint8Array,
	width: number,
	height: number,
	sx: number,
	sy: number,
	isLanczos2: boolean,
	outSample: Float64Array,
): boolean {
	if (sx < -0.5 || sx > width - 0.5 || sy < -0.5 || sy > height - 0.5) {
		return false;
	}

	const ix0 = Math.floor(sx);
	const iy0 = Math.floor(sy);
	const fx = sx - ix0;
	const fy = sy - iy0;

	const taps = isLanczos2 ? 4 : 6;
	const offsetBase = isLanczos2 ? -1 : -2;
	const weights = isLanczos2 ? LANCZOS2_WEIGHTS : LANCZOS3_WEIGHTS;
	const ox = ((fx * WEIGHT_BINS + 0.5) | 0) * taps;
	const oy = ((fy * WEIGHT_BINS + 0.5) | 0) * taps;

	let accR = 0;
	let accG = 0;
	let accB = 0;
	let accA = 0;

	for (let ky = 0; ky < taps; ky++) {
		const wY = weights[oy + ky] ?? 0;
		if (wY === 0) continue;
		const py = Math.max(0, Math.min(height - 1, iy0 + ky + offsetBase));
		const rowOffset = py * width;
		for (let kx = 0; kx < taps; kx++) {
			const wX = weights[ox + kx] ?? 0;
			const w = wY * wX;
			if (w === 0) continue;
			const px = Math.max(0, Math.min(width - 1, ix0 + kx + offsetBase));
			const idx = (rowOffset + px) * 4;
			const rawA = src[idx + 3] ?? 0;
			if (rawA === 0) continue;
			const aw = rawA * INV_255 * w;
			accR += (src[idx] ?? 0) * aw;
			accG += (src[idx + 1] ?? 0) * aw;
			accB += (src[idx + 2] ?? 0) * aw;
			accA += aw;
		}
	}

	const clampedA = Math.max(0, Math.min(1, accA));
	if (clampedA <= 1e-4) {
		return false;
	}

	outSample[0] = accR;
	outSample[1] = accG;
	outSample[2] = accB;
	outSample[3] = clampedA;
	return true;
}

export function warpHomography(
	rgbaBuffer: Buffer | Uint8Array,
	width: number,
	height: number,
	quad: PerspectiveQuad,
	options: WarpHomographyOptions = {},
): WarpHomographyResult {
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width <= 0 ||
		height <= 0
	) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"width and height must be positive integers",
		);
	}
	if (rgbaBuffer.byteLength !== width * height * 4) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Expected ${width * height * 4} RGBA bytes, received ${rgbaBuffer.byteLength}`,
		);
	}
	if (!isValidConvexQuad(quad)) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"perspective.quad must be a strictly convex quadrilateral",
		);
	}

	const supersample = options.supersample ?? 2;
	const kernel = options.kernel ?? "lanczos3";
	const isLanczos2 = kernel === "lanczos2";
	const src =
		rgbaBuffer instanceof Uint8Array ? rgbaBuffer : new Uint8Array(rgbaBuffer);
	const srcCorners: [number, number][] = [
		[0, 0],
		[width - 1, 0],
		[width - 1, height - 1],
		[0, height - 1],
	];
	const dstCorners: [number, number][] = quad.map(([nx, ny]) => [
		nx * (width - 1),
		ny * (height - 1),
	]);

	const h = solveInverseHomographyMatrix(srcCorners, dstCorners);
	const h0 = h[0] ?? 0;
	const h1 = h[1] ?? 0;
	const h2 = h[2] ?? 0;
	const h3 = h[3] ?? 0;
	const h4 = h[4] ?? 0;
	const h5 = h[5] ?? 0;
	const h6 = h[6] ?? 0;
	const h7 = h[7] ?? 0;
	const h8 = h[8] ?? 1;

	let minX = width - 1;
	let maxX = 0;
	let minY = height - 1;
	let maxY = 0;
	for (const [dx, dy] of dstCorners) {
		if (dx < minX) minX = dx;
		if (dx > maxX) maxX = dx;
		if (dy < minY) minY = dy;
		if (dy > maxY) maxY = dy;
	}

	const xStart = Math.max(0, Math.floor(minX) - 1);
	const xEnd = Math.min(width - 1, Math.ceil(maxX) + 1);
	const yStart = Math.max(0, Math.floor(minY) - 1);
	const yEnd = Math.min(height - 1, Math.ceil(maxY) + 1);

	let srcMinX = width;
	let srcMaxX = -1;
	let srcMinY = height;
	let srcMaxY = -1;
	for (let y = 0; y < height; y++) {
		const rowOffset = y * width * 4;
		for (let x = 0; x < width; x++) {
			if ((src[rowOffset + x * 4 + 3] ?? 0) !== 0) {
				if (x < srcMinX) srcMinX = x;
				if (x > srcMaxX) srcMaxX = x;
				if (y < srcMinY) srcMinY = y;
				if (y > srcMaxY) srcMaxY = y;
			}
		}
	}

	const out = Buffer.alloc(width * height * 4);
	if (srcMaxX < srcMinX || srcMaxY < srcMinY) {
		return { data: out, width, height };
	}

	const boundRadius = isLanczos2 ? 2 : LANCZOS_A;
	const boundMinX = srcMinX - boundRadius;
	const boundMaxX = srcMaxX + boundRadius;
	const boundMinY = srcMinY - boundRadius;
	const boundMaxY = srcMaxY + boundRadius;
	const sampleBuf = new Float64Array(4);
	const rowStride = width * 4;

	if (supersample === 1) {
		const integralStride = width + 1;
		const nonOpaqueIntegral = buildNonOpaqueIntegral(src, width, height);
		const outView = new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
		const padLo = isLanczos2 ? 1 : 2;
		const padHi = isLanczos2 ? 2 : 3;
		const maxIx = width - 1 - padHi;
		const maxIy = height - 1 - padHi;
		const wTable = isLanczos2 ? LANCZOS2_WEIGHTS : LANCZOS3_WEIGHTS;

		for (let y = yStart; y <= yEnd; y++) {
			let u = h0 * xStart + h1 * y + h2;
			let v = h3 * xStart + h4 * y + h5;
			let d = h6 * xStart + h7 * y + h8;
			const outRow = y * rowStride;

			for (let x = xStart; x <= xEnd; x++) {
				const denom = d;
				const curU = u;
				const curV = v;
				u += h0;
				v += h3;
				d += h6;

				if (denom > -1e-9 && denom < 1e-9) continue;
				const invD = 1 / denom;
				const sx = curU * invD;
				const sy = curV * invD;
				if (
					sx < boundMinX ||
					sx > boundMaxX ||
					sy < boundMinY ||
					sy > boundMaxY
				) {
					continue;
				}

				const ix = sx | 0;
				const iy = sy | 0;
				if (
					sx >= padLo &&
					sy >= padLo &&
					ix >= padLo &&
					iy >= padLo &&
					ix <= maxIx &&
					iy <= maxIy &&
					isRectAllOpaque(
						nonOpaqueIntegral,
						integralStride,
						ix - padLo,
						iy - padLo,
						ix + padHi,
						iy + padHi,
					)
				) {
					const outIdx = outRow + x * 4;
					if (isLanczos2) {
						const ox = (((sx - ix) * WEIGHT_BINS + 0.5) | 0) * 4;
						const oy = (((sy - iy) * WEIGHT_BINS + 0.5) | 0) * 4;
						const wx0 = wTable[ox] ?? 0;
						const wx1 = wTable[ox + 1] ?? 0;
						const wx2 = wTable[ox + 2] ?? 0;
						const wx3 = wTable[ox + 3] ?? 0;
						const wy0 = wTable[oy] ?? 0;
						const wy1 = wTable[oy + 1] ?? 0;
						const wy2 = wTable[oy + 2] ?? 0;
						const wy3 = wTable[oy + 3] ?? 0;

						const r0 = (iy - 1) * rowStride + (ix - 1) * 4;
						const r1 = r0 + rowStride;
						const r2 = r1 + rowStride;
						const r3 = r2 + rowStride;

						const accR =
							((src[r0] ?? 0) * wx0 +
								(src[r0 + 4] ?? 0) * wx1 +
								(src[r0 + 8] ?? 0) * wx2 +
								(src[r0 + 12] ?? 0) * wx3) *
								wy0 +
							((src[r1] ?? 0) * wx0 +
								(src[r1 + 4] ?? 0) * wx1 +
								(src[r1 + 8] ?? 0) * wx2 +
								(src[r1 + 12] ?? 0) * wx3) *
								wy1 +
							((src[r2] ?? 0) * wx0 +
								(src[r2 + 4] ?? 0) * wx1 +
								(src[r2 + 8] ?? 0) * wx2 +
								(src[r2 + 12] ?? 0) * wx3) *
								wy2 +
							((src[r3] ?? 0) * wx0 +
								(src[r3 + 4] ?? 0) * wx1 +
								(src[r3 + 8] ?? 0) * wx2 +
								(src[r3 + 12] ?? 0) * wx3) *
								wy3;

						const accG =
							((src[r0 + 1] ?? 0) * wx0 +
								(src[r0 + 5] ?? 0) * wx1 +
								(src[r0 + 9] ?? 0) * wx2 +
								(src[r0 + 13] ?? 0) * wx3) *
								wy0 +
							((src[r1 + 1] ?? 0) * wx0 +
								(src[r1 + 5] ?? 0) * wx1 +
								(src[r1 + 9] ?? 0) * wx2 +
								(src[r1 + 13] ?? 0) * wx3) *
								wy1 +
							((src[r2 + 1] ?? 0) * wx0 +
								(src[r2 + 5] ?? 0) * wx1 +
								(src[r2 + 9] ?? 0) * wx2 +
								(src[r2 + 13] ?? 0) * wx3) *
								wy2 +
							((src[r3 + 1] ?? 0) * wx0 +
								(src[r3 + 5] ?? 0) * wx1 +
								(src[r3 + 9] ?? 0) * wx2 +
								(src[r3 + 13] ?? 0) * wx3) *
								wy3;

						const accB =
							((src[r0 + 2] ?? 0) * wx0 +
								(src[r0 + 6] ?? 0) * wx1 +
								(src[r0 + 10] ?? 0) * wx2 +
								(src[r0 + 14] ?? 0) * wx3) *
								wy0 +
							((src[r1 + 2] ?? 0) * wx0 +
								(src[r1 + 6] ?? 0) * wx1 +
								(src[r1 + 10] ?? 0) * wx2 +
								(src[r1 + 14] ?? 0) * wx3) *
								wy1 +
							((src[r2 + 2] ?? 0) * wx0 +
								(src[r2 + 6] ?? 0) * wx1 +
								(src[r2 + 10] ?? 0) * wx2 +
								(src[r2 + 14] ?? 0) * wx3) *
								wy2 +
							((src[r3 + 2] ?? 0) * wx0 +
								(src[r3 + 6] ?? 0) * wx1 +
								(src[r3 + 10] ?? 0) * wx2 +
								(src[r3 + 14] ?? 0) * wx3) *
								wy3;

						outView[outIdx] =
							accR < 0 ? 0 : accR > 255 ? 255 : (accR + 0.5) | 0;
						outView[outIdx + 1] =
							accG < 0 ? 0 : accG > 255 ? 255 : (accG + 0.5) | 0;
						outView[outIdx + 2] =
							accB < 0 ? 0 : accB > 255 ? 255 : (accB + 0.5) | 0;
						outView[outIdx + 3] = 255;
					} else {
						const ox = (((sx - ix) * WEIGHT_BINS + 0.5) | 0) * 6;
						const oy = (((sy - iy) * WEIGHT_BINS + 0.5) | 0) * 6;
						const wx0 = wTable[ox] ?? 0;
						const wx1 = wTable[ox + 1] ?? 0;
						const wx2 = wTable[ox + 2] ?? 0;
						const wx3 = wTable[ox + 3] ?? 0;
						const wx4 = wTable[ox + 4] ?? 0;
						const wx5 = wTable[ox + 5] ?? 0;
						let rb = (iy - 2) * rowStride + (ix - 2) * 4;
						let accR = 0;
						let accG = 0;
						let accB = 0;
						for (let ky = 0; ky < 6; ky++) {
							const wy = wTable[oy + ky] ?? 0;
							accR +=
								((src[rb] ?? 0) * wx0 +
									(src[rb + 4] ?? 0) * wx1 +
									(src[rb + 8] ?? 0) * wx2 +
									(src[rb + 12] ?? 0) * wx3 +
									(src[rb + 16] ?? 0) * wx4 +
									(src[rb + 20] ?? 0) * wx5) *
								wy;
							accG +=
								((src[rb + 1] ?? 0) * wx0 +
									(src[rb + 5] ?? 0) * wx1 +
									(src[rb + 9] ?? 0) * wx2 +
									(src[rb + 13] ?? 0) * wx3 +
									(src[rb + 17] ?? 0) * wx4 +
									(src[rb + 21] ?? 0) * wx5) *
								wy;
							accB +=
								((src[rb + 2] ?? 0) * wx0 +
									(src[rb + 6] ?? 0) * wx1 +
									(src[rb + 10] ?? 0) * wx2 +
									(src[rb + 14] ?? 0) * wx3 +
									(src[rb + 18] ?? 0) * wx4 +
									(src[rb + 22] ?? 0) * wx5) *
								wy;
							rb += rowStride;
						}
						outView[outIdx] =
							accR < 0 ? 0 : accR > 255 ? 255 : (accR + 0.5) | 0;
						outView[outIdx + 1] =
							accG < 0 ? 0 : accG > 255 ? 255 : (accG + 0.5) | 0;
						outView[outIdx + 2] =
							accB < 0 ? 0 : accB > 255 ? 255 : (accB + 0.5) | 0;
						outView[outIdx + 3] = 255;
					}
					continue;
				}

				if (
					samplePremultipliedInto(
						src,
						width,
						height,
						sx,
						sy,
						isLanczos2,
						sampleBuf,
					)
				) {
					const avgA = sampleBuf[3] ?? 0;
					const outIdx = outRow + x * 4;
					outView[outIdx] = Math.max(
						0,
						Math.min(255, Math.round((sampleBuf[0] ?? 0) / avgA)),
					);
					outView[outIdx + 1] = Math.max(
						0,
						Math.min(255, Math.round((sampleBuf[1] ?? 0) / avgA)),
					);
					outView[outIdx + 2] = Math.max(
						0,
						Math.min(255, Math.round((sampleBuf[2] ?? 0) / avgA)),
					);
					outView[outIdx + 3] = Math.max(
						0,
						Math.min(255, Math.round(avgA * 255)),
					);
				}
			}
		}

		return { data: out, width, height };
	}

	const subOffsets = [-0.25, 0.25];
	const invSubCount = 0.25;

	for (let y = yStart; y <= yEnd; y++) {
		for (let x = xStart; x <= xEnd; x++) {
			let sumR = 0;
			let sumG = 0;
			let sumB = 0;
			let sumA = 0;

			for (const oy of subOffsets) {
				const py = y + oy;
				for (const ox of subOffsets) {
					const px = x + ox;
					const denom = h6 * px + h7 * py + h8;
					if (Math.abs(denom) <= 1e-9) continue;
					const sx = (h0 * px + h1 * py + h2) / denom;
					const sy = (h3 * px + h4 * py + h5) / denom;
					if (
						sx < boundMinX ||
						sx > boundMaxX ||
						sy < boundMinY ||
						sy > boundMaxY
					) {
						continue;
					}

					if (
						samplePremultipliedInto(
							src,
							width,
							height,
							sx,
							sy,
							isLanczos2,
							sampleBuf,
						)
					) {
						sumR += sampleBuf[0] ?? 0;
						sumG += sampleBuf[1] ?? 0;
						sumB += sampleBuf[2] ?? 0;
						sumA += sampleBuf[3] ?? 0;
					}
				}
			}

			const avgA = sumA * invSubCount;
			if (avgA <= 1e-4) continue;
			const outIdx = (y * width + x) * 4;
			out[outIdx] = Math.max(
				0,
				Math.min(255, Math.round((sumR * invSubCount) / avgA)),
			);
			out[outIdx + 1] = Math.max(
				0,
				Math.min(255, Math.round((sumG * invSubCount) / avgA)),
			);
			out[outIdx + 2] = Math.max(
				0,
				Math.min(255, Math.round((sumB * invSubCount) / avgA)),
			);
			out[outIdx + 3] = Math.max(0, Math.min(255, Math.round(avgA * 255)));
		}
	}

	return { data: out, width, height };
}
