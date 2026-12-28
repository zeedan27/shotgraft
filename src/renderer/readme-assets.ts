import { generatePictureMarkdown } from "../contracts/readme-text.js";
import type { ShotSpecInput } from "../contracts/shot-spec.js";
import {
	type RenderMockupInput,
	type RenderMockupResult,
	type RenderOptions,
	renderMockup,
} from "./pipeline.js";

export {
	canonicalizeShotSpecJson,
	generatePictureMarkdown,
} from "../contracts/readme-text.js";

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
