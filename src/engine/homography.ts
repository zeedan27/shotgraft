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
}

export interface WarpHomographyResult {
	data: Buffer;
	width: number;
	height: number;
}

const LANCZOS_A = 3;
const LUT_SIZE = 4096;
const LUT_SCALE = LUT_SIZE / LANCZOS_A;
const INV_255 = 1 / 255;

function buildLanczosLut(): Float32Array {
	const lut = new Float32Array(LUT_SIZE + 1);
	lut[0] = 1;
	for (let i = 1; i <= LUT_SIZE; i++) {
		const x = (i / LUT_SIZE) * LANCZOS_A;
		if (x >= LANCZOS_A) {
			lut[i] = 0;
		} else {
			const piX = Math.PI * x;
			const piXOverA = piX / LANCZOS_A;
			lut[i] = (Math.sin(piX) / piX) * (Math.sin(piXOverA) / piXOverA);
		}
	}
	return lut;
}

const LANCZOS_LUT = buildLanczosLut();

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

function lookupLanczos(distance: number): number {
	const absD = distance < 0 ? -distance : distance;
	if (absD >= LANCZOS_A) return 0;
	const idx = Math.min(LUT_SIZE, (absD * LUT_SCALE + 0.5) | 0);
	return LANCZOS_LUT[idx] ?? 0;
}

function sampleLanczos3PremultipliedInto(
	src: Buffer | Uint8Array,
	width: number,
	height: number,
	sx: number,
	sy: number,
	outSample: Float64Array,
): boolean {
	if (sx < -0.5 || sx > width - 0.5 || sy < -0.5 || sy > height - 0.5) {
		return false;
	}

	const ix0 = Math.floor(sx);
	const iy0 = Math.floor(sy);
	const fx = sx - ix0;
	const fy = sy - iy0;

	const wx0 = lookupLanczos(fx + 2);
	const wx1 = lookupLanczos(fx + 1);
	const wx2 = lookupLanczos(fx);
	const wx3 = lookupLanczos(fx - 1);
	const wx4 = lookupLanczos(fx - 2);
	const wx5 = lookupLanczos(fx - 3);
	const sumWx = wx0 + wx1 + wx2 + wx3 + wx4 + wx5;
	const invWx = sumWx !== 0 ? 1 / sumWx : 1;
	const nwx0 = wx0 * invWx;
	const nwx1 = wx1 * invWx;
	const nwx2 = wx2 * invWx;
	const nwx3 = wx3 * invWx;
	const nwx4 = wx4 * invWx;
	const nwx5 = wx5 * invWx;

	const wy0 = lookupLanczos(fy + 2);
	const wy1 = lookupLanczos(fy + 1);
	const wy2 = lookupLanczos(fy);
	const wy3 = lookupLanczos(fy - 1);
	const wy4 = lookupLanczos(fy - 2);
	const wy5 = lookupLanczos(fy - 3);
	const sumWy = wy0 + wy1 + wy2 + wy3 + wy4 + wy5;
	const invWy = sumWy !== 0 ? 1 / sumWy : 1;
	const nwy0 = wy0 * invWy;
	const nwy1 = wy1 * invWy;
	const nwy2 = wy2 * invWy;
	const nwy3 = wy3 * invWy;
	const nwy4 = wy4 * invWy;
	const nwy5 = wy5 * invWy;

	let accR = 0;
	let accG = 0;
	let accB = 0;
	let accA = 0;

	if (ix0 >= 2 && ix0 <= width - 4 && iy0 >= 2 && iy0 <= height - 4) {
		const baseX = (ix0 - 2) * 4;
		const rowStride = width * 4;
		const row0 = (iy0 - 2) * rowStride + baseX;
		for (let ky = 0; ky < 6; ky++) {
			const wY =
				ky === 0
					? nwy0
					: ky === 1
						? nwy1
						: ky === 2
							? nwy2
							: ky === 3
								? nwy3
								: ky === 4
									? nwy4
									: nwy5;
			if (wY === 0) continue;
			const rb = row0 + ky * rowStride;
			let rowR = 0;
			let rowG = 0;
			let rowB = 0;
			let rowA = 0;

			let a = src[rb + 3] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx0;
				rowR += (src[rb] ?? 0) * aw;
				rowG += (src[rb + 1] ?? 0) * aw;
				rowB += (src[rb + 2] ?? 0) * aw;
				rowA += aw;
			}
			a = src[rb + 7] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx1;
				rowR += (src[rb + 4] ?? 0) * aw;
				rowG += (src[rb + 5] ?? 0) * aw;
				rowB += (src[rb + 6] ?? 0) * aw;
				rowA += aw;
			}
			a = src[rb + 11] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx2;
				rowR += (src[rb + 8] ?? 0) * aw;
				rowG += (src[rb + 9] ?? 0) * aw;
				rowB += (src[rb + 10] ?? 0) * aw;
				rowA += aw;
			}
			a = src[rb + 15] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx3;
				rowR += (src[rb + 12] ?? 0) * aw;
				rowG += (src[rb + 13] ?? 0) * aw;
				rowB += (src[rb + 14] ?? 0) * aw;
				rowA += aw;
			}
			a = src[rb + 19] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx4;
				rowR += (src[rb + 16] ?? 0) * aw;
				rowG += (src[rb + 17] ?? 0) * aw;
				rowB += (src[rb + 18] ?? 0) * aw;
				rowA += aw;
			}
			a = src[rb + 23] ?? 0;
			if (a !== 0) {
				const aw = a * INV_255 * nwx5;
				rowR += (src[rb + 20] ?? 0) * aw;
				rowG += (src[rb + 21] ?? 0) * aw;
				rowB += (src[rb + 22] ?? 0) * aw;
				rowA += aw;
			}

			accR += rowR * wY;
			accG += rowG * wY;
			accB += rowB * wY;
			accA += rowA * wY;
		}
	} else {
		for (let ky = 0; ky < 6; ky++) {
			const wY =
				ky === 0
					? nwy0
					: ky === 1
						? nwy1
						: ky === 2
							? nwy2
							: ky === 3
								? nwy3
								: ky === 4
									? nwy4
									: nwy5;
			if (wY === 0) continue;
			const py = Math.max(0, Math.min(height - 1, iy0 + ky - 2));
			const rowOffset = py * width;
			for (let kx = 0; kx < 6; kx++) {
				const wX =
					kx === 0
						? nwx0
						: kx === 1
							? nwx1
							: kx === 2
								? nwx2
								: kx === 3
									? nwx3
									: kx === 4
										? nwx4
										: nwx5;
				const w = wY * wX;
				if (w === 0) continue;
				const px = Math.max(0, Math.min(width - 1, ix0 + kx - 2));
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
			if ((rgbaBuffer[rowOffset + x * 4 + 3] ?? 0) !== 0) {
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

	const boundMinX = srcMinX - LANCZOS_A;
	const boundMaxX = srcMaxX + LANCZOS_A;
	const boundMinY = srcMinY - LANCZOS_A;
	const boundMaxY = srcMaxY + LANCZOS_A;
	const sampleBuf = new Float64Array(4);

	const subOffsets = supersample === 2 ? [-0.25, 0.25] : [0];
	const invSubCount = 1 / (subOffsets.length * subOffsets.length);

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
						sampleLanczos3PremultipliedInto(
							rgbaBuffer,
							width,
							height,
							sx,
							sy,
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
