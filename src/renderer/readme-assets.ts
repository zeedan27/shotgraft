import type { ShotSpecInput } from "../contracts/shot-spec.js";
import { escapeXml } from "../security/input-guard.js";
import {
	type RenderMockupInput,
	type RenderMockupResult,
	type RenderOptions,
	renderMockup,
} from "./pipeline.js";

export interface DarkLightPairOptions extends RenderOptions {
	darkSrc: string;
	lightSrc: string;
	alt?: string;
}

export interface DarkLightPairResult {
	dark: RenderMockupResult;
	light: RenderMockupResult;
	pictureMarkdown: string;
}

export function generatePictureMarkdown(
	darkSrc: string,
	lightSrc: string,
	alt = "Mockup preview",
): string {
	return [
		"<picture>",
		`  <source media="(prefers-color-scheme: dark)" srcset="${escapeXml(darkSrc)}">`,
		`  <source media="(prefers-color-scheme: light)" srcset="${escapeXml(lightSrc)}">`,
		`  <img alt="${escapeXml(alt)}" src="${escapeXml(lightSrc)}">`,
		"</picture>",
	].join("\n");
}

function sortJsonValue(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => sortJsonValue(item));
	}
	if (value !== null && typeof value === "object") {
		const record = value as Record<string, unknown>;
		const sorted: Record<string, unknown> = {};
		for (const key of Object.keys(record).sort()) {
			const v = record[key];
			if (v !== undefined) {
				sorted[key] = sortJsonValue(v);
			}
		}
		return sorted;
	}
	return value;
}

export function canonicalizeShotSpecJson(value: unknown): string {
	return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`;
}

export async function renderDarkLightPair(
	input: RenderMockupInput,
	pairOptions: DarkLightPairOptions,
	shotSpec?: Partial<ShotSpecInput>,
): Promise<DarkLightPairResult> {
	const renderOpts: RenderOptions = {
		iconSvg: pairOptions.iconSvg,
		iconBuffer: pairOptions.iconBuffer,
	};

	const requestedStyle = shotSpec?.frame?.style;
	const shouldPairMacosFrame =
		requestedStyle === undefined ||
		requestedStyle === "macos-dark" ||
		requestedStyle === "macos-light";

	const darkSpec: Partial<ShotSpecInput> = {
		...shotSpec,
		theme: "dark",
		...(shouldPairMacosFrame
			? { frame: { ...shotSpec?.frame, style: "macos-dark" } }
			: {}),
	};
	const lightSpec: Partial<ShotSpecInput> = {
		...shotSpec,
		theme: "light",
		...(shouldPairMacosFrame
			? { frame: { ...shotSpec?.frame, style: "macos-light" } }
			: {}),
	};

	const [dark, light] = await Promise.all([
		renderMockup(input, darkSpec, renderOpts),
		renderMockup(input, lightSpec, renderOpts),
	]);

	const pictureMarkdown = generatePictureMarkdown(
		pairOptions.darkSrc,
		pairOptions.lightSrc,
		pairOptions.alt,
	);

	return {
		dark,
		light,
		pictureMarkdown,
	};
}
