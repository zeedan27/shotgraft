import path from "node:path";
import { ShotgraftError } from "../contracts/envelopes.js";
import {
	BACKGROUND_PRESETS,
	type BackgroundPreset,
} from "../contracts/shot-spec.js";
import {
	canonicalizeShotSpecJson,
	type RenderOptions,
	renderHeroBanner,
} from "../index.js";
import {
	assertNoExternalResources,
	readContainedFile,
	resolveContainedPath,
	writeFileAtomic,
} from "../security/index.js";

export interface HeroCommandOptions {
	title: string;
	subtitle?: string;
	badge?: string;
	icon?: string;
	out?: string;
	bg?: string;
	canvas?: string;
	theme?: string;
	sidecar?: boolean;
	json?: boolean;
}

export interface HeroCommandResult {
	outputPath: string;
	sidecarPath?: string;
	width: number;
	height: number;
	paletteStops: string[];
	durationMs: number;
}

const HERO_CANVAS_PRESETS = ["readme-hero", "og-card", "social-x"] as const;
type HeroCanvasPreset = (typeof HERO_CANVAS_PRESETS)[number];

function deriveSidecarRelPath(outputPath: string): string {
	return /\.png$/i.test(outputPath)
		? outputPath.replace(/\.png$/i, ".shotspec.json")
		: `${outputPath}.shotspec.json`;
}

export async function executeHeroCommand(
	opts: HeroCommandOptions,
	workspaceRoot: string,
): Promise<HeroCommandResult> {
	if (!opts.title || opts.title.trim().length === 0) {
		throw new ShotgraftError("VALIDATION_ERROR", "--title is required");
	}

	let bg: BackgroundPreset | undefined;
	if (opts.bg !== undefined) {
		if (!(BACKGROUND_PRESETS as readonly string[]).includes(opts.bg)) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Invalid --bg "${opts.bg}". Allowed: ${BACKGROUND_PRESETS.join(", ")}`,
			);
		}
		bg = opts.bg as BackgroundPreset;
	}

	let canvas: HeroCanvasPreset | undefined;
	if (opts.canvas !== undefined) {
		if (!(HERO_CANVAS_PRESETS as readonly string[]).includes(opts.canvas)) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Invalid --canvas "${opts.canvas}". Allowed: ${HERO_CANVAS_PRESETS.join(", ")}`,
			);
		}
		canvas = opts.canvas as HeroCanvasPreset;
	}

	let theme: "dark" | "light" | undefined;
	if (opts.theme !== undefined) {
		if (opts.theme !== "dark" && opts.theme !== "light") {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Invalid --theme "${opts.theme}". Allowed: dark, light`,
			);
		}
		theme = opts.theme;
	}

	const outRel = opts.out ?? "hero.png";
	assertNoExternalResources(outRel);
	if (opts.icon !== undefined) {
		assertNoExternalResources(opts.icon);
	}
	const absOut = resolveContainedPath(workspaceRoot, outRel);
	const absSidecar = opts.sidecar
		? resolveContainedPath(workspaceRoot, deriveSidecarRelPath(outRel))
		: undefined;

	const renderOpts: RenderOptions = {};
	if (opts.icon !== undefined) {
		const iconBuf = readContainedFile(workspaceRoot, opts.icon);
		if (/\.svg$/i.test(opts.icon)) {
			renderOpts.iconSvg = iconBuf.toString("utf8");
		} else {
			renderOpts.iconBuffer = iconBuf;
		}
	}

	const res = await renderHeroBanner(
		{
			theme,
			canvas: { preset: canvas ?? "readme-hero" },
			background: bg !== undefined ? { preset: bg } : undefined,
			typography: {
				title: opts.title,
				subtitle: opts.subtitle,
				badge: opts.badge,
				position: "top",
				iconPath: opts.icon,
			},
		},
		renderOpts,
	);

	writeFileAtomic(absOut, res.pngBuffer);

	const toPosix = (p: string) =>
		path.relative(workspaceRoot, p).split(path.sep).join("/");

	let sidecarPath: string | undefined;
	if (absSidecar) {
		writeFileAtomic(absSidecar, canonicalizeShotSpecJson(res.resolvedSpec));
		sidecarPath = toPosix(absSidecar);
	}

	return {
		outputPath: toPosix(absOut),
		sidecarPath,
		width: res.width,
		height: res.height,
		paletteStops: res.paletteStops,
		durationMs: res.durationMs,
	};
}
