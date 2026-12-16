import fs from "node:fs";
import path from "node:path";
import {
	errorEnvelope,
	logStderr,
	ShotgraftError,
} from "../contracts/envelopes.js";
import type {
	BeautifyReadmeInput,
	ComposeLayoutInput,
	CreateHeroBannerInput,
	FrameScreenshotInput,
	ListPresetsInput,
} from "../contracts/mcp-tools.js";
import { listPresets, type ShotSpec } from "../contracts/shot-spec.js";
import {
	canonicalizeShotSpecJson,
	composeMockup,
	generatePictureMarkdown,
	type RenderOptions,
	renderDarkLightPair,
	renderHeroBanner,
	renderMockup,
} from "../index.js";
import {
	assertNoExternalResources,
	readContainedFile,
	resolveContainedPath,
	writeFileAtomic,
} from "../security/index.js";

export interface McpTextContent {
	[key: string]: unknown;
	type: "text";
	text: string;
}

export interface McpToolResult {
	[key: string]: unknown;
	isError?: boolean;
	content: McpTextContent[];
}

export interface McpHandlerContext {
	workspaceRoot: string;
}

function okTextResult(payload: unknown): McpToolResult {
	return {
		content: [
			{
				type: "text",
				text:
					typeof payload === "string"
						? payload
						: JSON.stringify(payload, null, 2),
			},
		],
	};
}

function deriveSidecarRelPath(outputPath: string): string {
	return /\.png$/i.test(outputPath)
		? outputPath.replace(/\.png$/i, ".shotspec.json")
		: `${outputPath}.shotspec.json`;
}

function toPosixRelative(workspaceRoot: string, absPath: string): string {
	let canonicalRoot = path.resolve(workspaceRoot);
	try {
		canonicalRoot = fs.realpathSync(canonicalRoot);
	} catch {
		// Fallback to resolved root if workspaceRoot cannot be canonicalized
	}
	return path.relative(canonicalRoot, absPath).split(path.sep).join("/");
}

interface ResolvedOutputTargets {
	absOut: string;
	absSidecar?: string;
	outputRel: string;
	sidecarRel?: string;
}

function resolveOutputTargets(
	workspaceRoot: string,
	outputPath: string,
	writeSidecar: boolean,
): ResolvedOutputTargets {
	assertNoExternalResources(outputPath);
	const absOut = resolveContainedPath(workspaceRoot, outputPath);

	if (!writeSidecar) {
		return {
			absOut,
			outputRel: toPosixRelative(workspaceRoot, absOut),
		};
	}

	const sidecarPath = deriveSidecarRelPath(outputPath);
	assertNoExternalResources(sidecarPath);
	const absSidecar = resolveContainedPath(workspaceRoot, sidecarPath);

	return {
		absOut,
		absSidecar,
		outputRel: toPosixRelative(workspaceRoot, absOut),
		sidecarRel: toPosixRelative(workspaceRoot, absSidecar),
	};
}

function writeResolvedOutputTargets(
	targets: ResolvedOutputTargets,
	pngBuffer: Buffer,
	resolvedSpec: ShotSpec,
	inputs: ShotSpec["inputs"],
): { outputPath: string; sidecarPath?: string } {
	writeFileAtomic(targets.absOut, pngBuffer);

	if (!targets.absSidecar) {
		return { outputPath: targets.outputRel };
	}

	const sidecarSpec: ShotSpec = {
		...resolvedSpec,
		inputs,
	};
	writeFileAtomic(targets.absSidecar, canonicalizeShotSpecJson(sidecarSpec));

	return {
		outputPath: targets.outputRel,
		sidecarPath: targets.sidecarRel,
	};
}

function loadIconOptions(
	iconPath: string | undefined,
	workspaceRoot: string,
): RenderOptions {
	if (!iconPath) return {};
	assertNoExternalResources(iconPath);
	const iconBuf = readContainedFile(workspaceRoot, iconPath);
	if (/\.svg$/i.test(iconPath)) {
		return { iconSvg: iconBuf.toString("utf8") };
	}
	return { iconBuffer: iconBuf };
}

export function wrapMcpHandler<TArgs>(
	toolName: string,
	handler: (args: TArgs, ctx: McpHandlerContext) => Promise<McpToolResult>,
	ctx: McpHandlerContext,
): (args: TArgs) => Promise<McpToolResult> {
	return async (args: TArgs): Promise<McpToolResult> => {
		try {
			return await handler(args, ctx);
		} catch (err) {
			const envelope = errorEnvelope(err);
			const code = envelope.ok ? "RENDER_ERROR" : envelope.error.code;
			const message = envelope.ok ? "Unexpected error" : envelope.error.message;
			logStderr("error", "mcp_tool_error", { toolName, code, message });
			return {
				isError: true,
				content: [
					{
						type: "text",
						text: JSON.stringify(envelope, null, 2),
					},
				],
			};
		}
	};
}

export async function handleFrameScreenshot(
	args: FrameScreenshotInput,
	ctx: McpHandlerContext,
): Promise<McpToolResult> {
	if (args.inputPath === undefined && args.ansiText === undefined) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"Either inputPath or ansiText must be provided",
		);
	}
	if (args.inputPath !== undefined) {
		assertNoExternalResources(args.inputPath);
	}
	assertNoExternalResources(args.outputPath);

	const outTargets = resolveOutputTargets(
		ctx.workspaceRoot,
		args.outputPath,
		args.writeSidecar !== false,
	);
	if (args.inputPath !== undefined) {
		resolveContainedPath(ctx.workspaceRoot, args.inputPath);
	}

	const input =
		args.inputPath !== undefined
			? readContainedFile(ctx.workspaceRoot, args.inputPath)
			: { ansiText: args.ansiText ?? "" };

	const frameStyle =
		args.frame ??
		(args.inputPath === undefined ? "terminal-ghostty" : "macos-dark");

	const res = await renderMockup(input, {
		theme: args.theme,
		canvas: args.canvas
			? { preset: args.canvas, padding: args.padding }
			: args.padding !== undefined
				? { padding: args.padding }
				: undefined,
		frame: {
			style: frameStyle,
			title: args.title,
			url: args.url,
		},
		background: args.background ? { preset: args.background } : undefined,
		perspective: args.perspective ? { preset: args.perspective } : undefined,
	});

	const sidecarInputs: ShotSpec["inputs"] =
		args.inputPath !== undefined
			? [{ kind: "image", path: args.inputPath }]
			: [{ kind: "ansi-text", text: args.ansiText }];

	const files = writeResolvedOutputTargets(
		outTargets,
		res.pngBuffer,
		res.resolvedSpec,
		sidecarInputs,
	);

	return okTextResult({
		...files,
		width: res.width,
		height: res.height,
		paletteStops: res.paletteStops,
		durationMs: res.durationMs,
	});
}

export async function handleCreateHeroBanner(
	args: CreateHeroBannerInput,
	ctx: McpHandlerContext,
): Promise<McpToolResult> {
	assertNoExternalResources(args.outputPath);
	if (args.iconPath !== undefined) {
		assertNoExternalResources(args.iconPath);
	}
	const outTargets = resolveOutputTargets(
		ctx.workspaceRoot,
		args.outputPath,
		args.writeSidecar !== false,
	);
	if (args.iconPath !== undefined) {
		resolveContainedPath(ctx.workspaceRoot, args.iconPath);
	}
	const renderOpts = loadIconOptions(args.iconPath, ctx.workspaceRoot);

	const res = await renderHeroBanner(
		{
			theme: args.theme,
			canvas: { preset: args.canvas ?? "readme-hero" },
			background: args.background ? { preset: args.background } : undefined,
			typography: {
				title: args.title,
				subtitle: args.subtitle,
				badge: args.badge,
				position: "top",
				iconPath: args.iconPath,
			},
		},
		renderOpts,
	);

	const files = writeResolvedOutputTargets(
		outTargets,
		res.pngBuffer,
		res.resolvedSpec,
		undefined,
	);

	return okTextResult({
		...files,
		width: res.width,
		height: res.height,
		paletteStops: res.paletteStops,
		durationMs: res.durationMs,
	});
}

export async function handleComposeLayout(
	args: ComposeLayoutInput,
	ctx: McpHandlerContext,
): Promise<McpToolResult> {
	assertNoExternalResources(args.outputPath);
	for (const p of args.inputPaths) {
		assertNoExternalResources(p);
	}

	const outTargets = resolveOutputTargets(
		ctx.workspaceRoot,
		args.outputPath,
		args.writeSidecar !== false,
	);
	for (const p of args.inputPaths) {
		resolveContainedPath(ctx.workspaceRoot, p);
	}

	const buffers = args.inputPaths.map((p) => ({
		imageBuffer: readContainedFile(ctx.workspaceRoot, p),
	}));

	const res = await composeMockup(buffers, {
		theme: args.theme,
		layout: { kind: args.layout ?? "side-by-side" },
		frame: args.frame ? { style: args.frame } : undefined,
		background: args.background ? { preset: args.background } : undefined,
		typography: args.title ? { title: args.title, position: "top" } : undefined,
	});

	const sidecarInputs: ShotSpec["inputs"] = args.inputPaths.map((p) => ({
		kind: "image",
		path: p,
	}));

	const files = writeResolvedOutputTargets(
		outTargets,
		res.pngBuffer,
		res.resolvedSpec,
		sidecarInputs,
	);

	return okTextResult({
		...files,
		width: res.width,
		height: res.height,
		paletteStops: res.paletteStops,
		durationMs: res.durationMs,
	});
}

export async function handleBeautifyReadme(
	args: BeautifyReadmeInput,
	ctx: McpHandlerContext,
): Promise<McpToolResult> {
	assertNoExternalResources(args.inputDir);
	assertNoExternalResources(args.outputDir);

	const absInputDir = resolveContainedPath(ctx.workspaceRoot, args.inputDir);
	const absOutputDir = resolveContainedPath(ctx.workspaceRoot, args.outputDir);

	if (!fs.existsSync(absInputDir)) {
		throw new ShotgraftError(
			"FILE_NOT_FOUND",
			`Input directory not found: ${args.inputDir}`,
		);
	}
	if (!fs.statSync(absInputDir).isDirectory()) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`inputDir is not a directory: ${args.inputDir}`,
		);
	}

	const imageFiles = fs
		.readdirSync(absInputDir, { withFileTypes: true })
		.filter(
			(entry) => entry.isFile() && /\.(png|jpe?g|webp)$/i.test(entry.name),
		)
		.map((entry) => entry.name)
		.sort();

	if (imageFiles.length === 0) {
		throw new ShotgraftError(
			"FILE_NOT_FOUND",
			`No PNG, JPEG, or WebP screenshots found in ${args.inputDir}`,
		);
	}

	const plannedAssets = imageFiles.map((fileName) => {
		const relInput = path.join(args.inputDir, fileName);
		const absInput = resolveContainedPath(ctx.workspaceRoot, relInput);
		const stem = fileName.replace(/\.[^.]+$/, "");
		const darkAbs = resolveContainedPath(
			ctx.workspaceRoot,
			path.join(args.outputDir, `${stem}-dark.png`),
		);
		const lightAbs = resolveContainedPath(
			ctx.workspaceRoot,
			path.join(args.outputDir, `${stem}-light.png`),
		);
		const sidecarAbs = resolveContainedPath(
			ctx.workspaceRoot,
			path.join(args.outputDir, `${stem}.shotspec.json`),
		);
		return {
			fileName,
			relInput,
			inputRelPosix: toPosixRelative(ctx.workspaceRoot, absInput),
			stem,
			darkAbs,
			lightAbs,
			sidecarAbs,
			darkSrc: toPosixRelative(ctx.workspaceRoot, darkAbs),
			lightSrc: toPosixRelative(ctx.workspaceRoot, lightAbs),
		};
	});

	const plannedHero = args.heroTitle
		? {
				heroDarkAbs: resolveContainedPath(
					ctx.workspaceRoot,
					path.join(args.outputDir, "hero-dark.png"),
				),
				heroLightAbs: resolveContainedPath(
					ctx.workspaceRoot,
					path.join(args.outputDir, "hero-light.png"),
				),
				heroSidecarAbs: resolveContainedPath(
					ctx.workspaceRoot,
					path.join(args.outputDir, "hero.shotspec.json"),
				),
			}
		: undefined;

	const generatedAssets: Array<{
		source: string;
		darkPath: string;
		lightPath: string;
		sidecarPath: string;
		pictureMarkdown: string;
	}> = [];

	for (const asset of plannedAssets) {
		const rawBuf = readContainedFile(ctx.workspaceRoot, asset.relInput);

		const pair = await renderDarkLightPair(
			rawBuf,
			{ darkSrc: asset.darkSrc, lightSrc: asset.lightSrc, alt: asset.stem },
			{
				frame: args.frame ? { style: args.frame } : undefined,
				background: args.background ? { preset: args.background } : undefined,
			},
		);

		writeFileAtomic(asset.darkAbs, pair.dark.pngBuffer);
		writeFileAtomic(asset.lightAbs, pair.light.pngBuffer);
		writeFileAtomic(
			asset.sidecarAbs,
			canonicalizeShotSpecJson({
				...pair.dark.resolvedSpec,
				inputs: [
					{
						kind: "image",
						path: asset.inputRelPosix,
					},
				],
			}),
		);

		generatedAssets.push({
			source: asset.fileName,
			darkPath: asset.darkSrc,
			lightPath: asset.lightSrc,
			sidecarPath: toPosixRelative(ctx.workspaceRoot, asset.sidecarAbs),
			pictureMarkdown: pair.pictureMarkdown,
		});
	}

	let heroAsset:
		| {
				darkPath: string;
				lightPath: string;
				sidecarPath: string;
				pictureMarkdown: string;
		  }
		| undefined;

	if (args.heroTitle && plannedHero) {
		const { heroDarkAbs, heroLightAbs, heroSidecarAbs } = plannedHero;

		const [heroDark, heroLight] = await Promise.all([
			renderHeroBanner({
				theme: "dark",
				background: args.background ? { preset: args.background } : undefined,
				typography: {
					title: args.heroTitle,
					subtitle: args.heroSubtitle,
					position: "top",
				},
			}),
			renderHeroBanner({
				theme: "light",
				background: args.background ? { preset: args.background } : undefined,
				typography: {
					title: args.heroTitle,
					subtitle: args.heroSubtitle,
					position: "top",
				},
			}),
		]);

		writeFileAtomic(heroDarkAbs, heroDark.pngBuffer);
		writeFileAtomic(heroLightAbs, heroLight.pngBuffer);
		writeFileAtomic(
			heroSidecarAbs,
			canonicalizeShotSpecJson(heroDark.resolvedSpec),
		);

		const darkSrc = toPosixRelative(ctx.workspaceRoot, heroDarkAbs);
		const lightSrc = toPosixRelative(ctx.workspaceRoot, heroLightAbs);
		heroAsset = {
			darkPath: darkSrc,
			lightPath: lightSrc,
			sidecarPath: toPosixRelative(ctx.workspaceRoot, heroSidecarAbs),
			pictureMarkdown: generatePictureMarkdown(
				darkSrc,
				lightSrc,
				args.heroTitle,
			),
		};
	}

	return okTextResult({
		outputDir: toPosixRelative(ctx.workspaceRoot, absOutputDir),
		assets: generatedAssets,
		hero: heroAsset,
	});
}

export async function handleListPresets(
	args: ListPresetsInput,
): Promise<McpToolResult> {
	return okTextResult(listPresets(args.category ?? "all"));
}
