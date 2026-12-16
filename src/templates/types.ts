import type { ShotSpec } from "../contracts/shot-spec.js";

export interface SceneSlot {
	id: string;
	imageDataUri?: string;
	ansiText?: string;
	caption?: string;
	width?: number;
	height?: number;
}

export interface BezelContentBox {
	x: number;
	y: number;
	width: number;
	height: number;
	cornerRadius: number;
	topCornerRadius?: number;
	bottomCornerRadius?: number;
}

export interface BezelRenderInput {
	id: string;
	frame: ShotSpec["frame"];
	theme: ShotSpec["theme"];
	x: number;
	y: number;
	width: number;
	height: number;
	contentDataUri?: string;
	ansiText?: string;
	shadowFilterAttr?: string;
}

export interface BezelRenderOutput {
	defs: string;
	body: string;
	backBody: string;
	frontBody: string;
	contentBox: BezelContentBox;
}

export interface BackgroundRenderOutput {
	defs: string;
	body: string;
}

export interface ShadowRenderOutput {
	defs: string;
	filterAttr: string;
}

export interface ResolvedSceneInput {
	spec: ShotSpec;
	width: number;
	height: number;
	paletteStops: string[];
	slots: SceneSlot[];
	typographySvg?: string;
	iconDataUri?: string;
}
