import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ShotgraftError } from "../contracts/envelopes.js";

export interface BundledFontAsset {
	name: string;
	weight: 400 | 600;
	style: "normal";
	path: string;
	data: ArrayBuffer;
}

export interface BundledFonts {
	sansRegular: BundledFontAsset;
	sansSemibold: BundledFontAsset;
	monoRegular: BundledFontAsset;
	fontFiles: readonly string[];
	satoriFonts: readonly {
		name: string;
		data: ArrayBuffer;
		weight: 400 | 600;
		style: "normal";
	}[];
}

let cachedFonts: BundledFonts | undefined;

function resolveFontsDir(): string {
	const moduleDir = dirname(fileURLToPath(import.meta.url));
	const candidates = [
		resolve(moduleDir, "../assets/fonts"),
		resolve(moduleDir, "../../assets/fonts"),
		resolve(moduleDir, "../../../assets/fonts"),
	];

	for (const candidate of candidates) {
		if (existsSync(join(candidate, "sans-regular.ttf"))) {
			return candidate;
		}
	}

	throw new ShotgraftError(
		"RENDER_ERROR",
		"Bundled SIL OFL fonts directory (assets/fonts) could not be located",
		{ searched: candidates },
	);
}

function loadFontAsset(
	fontsDir: string,
	filename: string,
	name: string,
	weight: 400 | 600,
): BundledFontAsset {
	const fontPath = join(fontsDir, filename);
	if (!existsSync(fontPath)) {
		throw new ShotgraftError(
			"RENDER_ERROR",
			`Required bundled font file is missing: ${filename}`,
			{ fontPath },
		);
	}
	const buf = readFileSync(fontPath);
	const data = buf.buffer.slice(
		buf.byteOffset,
		buf.byteOffset + buf.byteLength,
	);
	return {
		name,
		weight,
		style: "normal",
		path: fontPath,
		data,
	};
}

export function getBundledFonts(): BundledFonts {
	if (cachedFonts) {
		return cachedFonts;
	}

	const fontsDir = resolveFontsDir();
	const sansRegular = loadFontAsset(fontsDir, "sans-regular.ttf", "Inter", 400);
	const sansSemibold = loadFontAsset(
		fontsDir,
		"sans-semibold.ttf",
		"Inter",
		600,
	);
	const monoRegular = loadFontAsset(
		fontsDir,
		"mono-regular.ttf",
		"Source Code Pro",
		400,
	);

	cachedFonts = {
		sansRegular,
		sansSemibold,
		monoRegular,
		fontFiles: [sansRegular.path, sansSemibold.path, monoRegular.path],
		satoriFonts: [
			{
				name: sansRegular.name,
				data: sansRegular.data,
				weight: sansRegular.weight,
				style: sansRegular.style,
			},
			{
				name: sansSemibold.name,
				data: sansSemibold.data,
				weight: sansSemibold.weight,
				style: sansSemibold.style,
			},
			{
				name: monoRegular.name,
				data: monoRegular.data,
				weight: monoRegular.weight,
				style: monoRegular.style,
			},
		],
	};

	return cachedFonts;
}
