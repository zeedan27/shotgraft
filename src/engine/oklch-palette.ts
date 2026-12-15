import sharp from "sharp";
import { ShotgraftError } from "../contracts/envelopes.js";

export const MAX_INPUT_PIXELS = 67_108_864;

export interface OklchColor {
	L: number;
	C: number;
	h: number;
}

interface LabPoint {
	L: number;
	a: number;
	b: number;
}

const DEFAULT_FALLBACK_STOPS = ["#0f172a", "#334155", "#6366f1"] as const;

function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function srgbToLinear(c: number): number {
	const v = c / 255;
	return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbByte(c: number): number {
	const clamped = Math.max(0, Math.min(1, c));
	const s =
		clamped <= 0.0031308
			? 12.92 * clamped
			: 1.055 * clamped ** (1 / 2.4) - 0.055;
	return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function rgbToOklab(r: number, g: number, b: number): LabPoint {
	const lr = srgbToLinear(r);
	const lg = srgbToLinear(g);
	const lb = srgbToLinear(b);

	const l = Math.cbrt(
		0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
	);
	const m = Math.cbrt(
		0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
	);
	const s = Math.cbrt(
		0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
	);

	return {
		L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	};
}

function oklabToRgb(L: number, a: number, b: number): [number, number, number] {
	const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
	const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
	const s_ = L - 0.0894841775 * a - 1.291485548 * b;

	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;

	const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
	const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
	const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

	return [linearToSrgbByte(r), linearToSrgbByte(g), linearToSrgbByte(bl)];
}

export function rgbToOklch(r: number, g: number, b: number): OklchColor {
	const lab = rgbToOklab(r, g, b);
	const C = Math.hypot(lab.a, lab.b);
	let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
	if (h < 0) h += 360;
	return { L: lab.L, C, h };
}

export function oklchToRgb(color: OklchColor): [number, number, number] {
	const rad = (color.h * Math.PI) / 180;
	const a = color.C * Math.cos(rad);
	const b = color.C * Math.sin(rad);
	return oklabToRgb(color.L, a, b);
}

export function oklchToHex(color: OklchColor): string {
	const [r, g, b] = oklchToRgb(color);
	return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function oklabToHex(lab: LabPoint): string {
	const [r, g, b] = oklabToRgb(lab.L, lab.a, lab.b);
	return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

function labDistSq(p: LabPoint, q: LabPoint): number {
	const dL = p.L - q.L;
	const da = p.a - q.a;
	const db = p.b - q.b;
	return dL * dL + da * da + db * db;
}

function buildSynthesizedHarmoniousStops(
	base: LabPoint,
	stopCount: 2 | 3 | 4,
): string[] {
	const [r, g, b] = oklabToRgb(base.L, base.a, base.b);
	const lch = rgbToOklch(r, g, b);
	const candidates: OklchColor[] = [
		{ L: Math.max(0.18, lch.L - 0.18), C: lch.C * 0.9, h: lch.h },
		{ L: lch.L, C: lch.C, h: lch.h },
		{
			L: Math.min(0.86, lch.L + 0.16),
			C: Math.max(0.06, lch.C * 1.1),
			h: (lch.h + 32) % 360,
		},
		{
			L: Math.min(0.9, lch.L + 0.24),
			C: Math.max(0.05, lch.C * 0.85),
			h: (lch.h + 64) % 360,
		},
	];
	return candidates.slice(0, stopCount).map((c) => oklchToHex(c));
}

function isPixelLimitError(err: unknown): boolean {
	if (!(err instanceof Error)) return false;
	const msg = err.message.toLowerCase();
	return (
		msg.includes("pixel limit") ||
		msg.includes("exceeds pixel") ||
		msg.includes("input image exceeds")
	);
}

export async function extractOklchPalette(
	imageBuffer: Buffer | Uint8Array,
	stopCount: 2 | 3 | 4 = 3,
): Promise<string[]> {
	if (stopCount !== 2 && stopCount !== 3 && stopCount !== 4) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`stopCount must be 2, 3, or 4 (received ${String(stopCount)})`,
		);
	}

	let rawPixels: Buffer;
	try {
		const { data } = await sharp(imageBuffer, {
			limitInputPixels: MAX_INPUT_PIXELS,
		})
			.resize(64, 64, { fit: "fill" })
			.ensureAlpha()
			.raw()
			.toBuffer({ resolveWithObject: true });
		rawPixels = data;
	} catch (err) {
		if (isPixelLimitError(err)) {
			throw new ShotgraftError(
				"PIXEL_LIMIT_EXCEEDED",
				"Input image exceeds 64 MP (67,108,864 pixels) limit",
				undefined,
				err,
			);
		}
		throw new ShotgraftError(
			"UNSUPPORTED_FORMAT",
			"Unable to decode input image buffer",
			undefined,
			err,
		);
	}

	const points: LabPoint[] = [];
	for (let i = 0; i + 3 < rawPixels.length; i += 4) {
		const a = rawPixels[i + 3] ?? 0;
		if (a < 16) continue;
		const r = rawPixels[i] ?? 0;
		const g = rawPixels[i + 1] ?? 0;
		const b = rawPixels[i + 2] ?? 0;
		points.push(rgbToOklab(r, g, b));
	}

	if (points.length === 0) {
		return [...DEFAULT_FALLBACK_STOPS.slice(0, stopCount)];
	}

	// Deterministic k-means++ seeded with mulberry32(42)
	const rand = mulberry32(42);
	const firstIdx = Math.floor(rand() * points.length);
	const firstPt = points[firstIdx] ?? points[0];
	if (!firstPt) {
		return [...DEFAULT_FALLBACK_STOPS.slice(0, stopCount)];
	}

	const centroids: LabPoint[] = [{ ...firstPt }];
	const minDistSq = new Float64Array(points.length);

	for (let k = 1; k < stopCount; k++) {
		let totalWeight = 0;
		for (let i = 0; i < points.length; i++) {
			const pt = points[i];
			if (!pt) continue;
			let best = Number.POSITIVE_INFINITY;
			for (const c of centroids) {
				const d = labDistSq(pt, c);
				if (d < best) best = d;
			}
			minDistSq[i] = best;
			totalWeight += best;
		}

		if (totalWeight <= 1e-8) {
			break;
		}

		let target = rand() * totalWeight;
		let chosenIdx = points.length - 1;
		for (let i = 0; i < points.length; i++) {
			target -= minDistSq[i] ?? 0;
			if (target <= 0) {
				chosenIdx = i;
				break;
			}
		}
		const chosen = points[chosenIdx] ?? firstPt;
		centroids.push({ ...chosen });
	}

	const clusterCount = centroids.length;

	// Lloyd's refinement (12 deterministic iterations)
	const assignments = new Int32Array(points.length);
	for (let iter = 0; iter < 12; iter++) {
		const sumL = new Float64Array(clusterCount);
		const sumA = new Float64Array(clusterCount);
		const sumB = new Float64Array(clusterCount);
		const counts = new Int32Array(clusterCount);

		for (let i = 0; i < points.length; i++) {
			const pt = points[i];
			if (!pt) continue;
			let bestCluster = 0;
			let bestDist = Number.POSITIVE_INFINITY;
			for (let k = 0; k < clusterCount; k++) {
				const c = centroids[k];
				if (!c) continue;
				const d = labDistSq(pt, c);
				if (d < bestDist) {
					bestDist = d;
					bestCluster = k;
				}
			}
			assignments[i] = bestCluster;
			sumL[bestCluster] = (sumL[bestCluster] ?? 0) + pt.L;
			sumA[bestCluster] = (sumA[bestCluster] ?? 0) + pt.a;
			sumB[bestCluster] = (sumB[bestCluster] ?? 0) + pt.b;
			counts[bestCluster] = (counts[bestCluster] ?? 0) + 1;
		}

		for (let k = 0; k < clusterCount; k++) {
			const count = counts[k] ?? 0;
			if (count > 0) {
				centroids[k] = {
					L: (sumL[k] ?? 0) / count,
					a: (sumA[k] ?? 0) / count,
					b: (sumB[k] ?? 0) / count,
				};
			}
		}
	}

	centroids.sort((a, b) => a.L - b.L);
	const hexes = centroids.map((c) => oklabToHex(c));
	if (hexes.length < stopCount) {
		const synthesized = buildSynthesizedHarmoniousStops(
			centroids[0] ?? firstPt,
			stopCount,
		);
		for (const candidate of synthesized) {
			if (hexes.length >= stopCount) break;
			if (!hexes.includes(candidate)) {
				hexes.push(candidate);
			}
		}
		while (hexes.length < stopCount) {
			hexes.push(synthesized[hexes.length % synthesized.length] ?? "#334155");
		}
	}
	return hexes;
}
