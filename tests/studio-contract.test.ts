import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import * as readmeText from "../src/contracts/readme-text.js";
import {
	canonicalizeShotSpecJson,
	generatePictureMarkdown,
	MAX_ANSI_TEXT_LENGTH,
	MAX_INPUT_PIXELS,
	ShotgraftError,
	ShotSpecSchema,
} from "../src/index.js";
import { escapeXml, MAX_INPUT_FILE_BYTES } from "../src/security/index.js";
import {
	STUDIO_FORM_FIELDS,
	STUDIO_HEADERS,
	STUDIO_LIMITS,
	STUDIO_ROUTES,
	StudioSlotSchema,
	StudioSlotsSchema,
} from "../src/studio/contract.js";

const repoRoot = path.resolve(import.meta.dirname, "..");

function bareImportsFrom(...entries: string[]): string[] {
	const queue = entries.map((entry) => path.join(repoRoot, entry));
	const seen = new Set<string>();
	const bare = new Set<string>();
	for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
		if (seen.has(file)) continue;
		seen.add(file);
		const source = readFileSync(file, "utf8");
		for (const { fileName } of ts.preProcessFile(source, true, true)
			.importedFiles) {
			if (!fileName.startsWith(".")) {
				bare.add(fileName);
				continue;
			}
			const target = path
				.resolve(path.dirname(file), fileName)
				.replace(/\.js$/, ".ts");
			expect(existsSync(target), `${file} imports ${fileName}`).toBe(true);
			queue.push(target);
		}
	}
	return [...bare].sort();
}

function browserTypeErrors(...entries: string[]): string[] {
	const program = ts.createProgram(
		entries.map((entry) => path.join(repoRoot, entry)),
		{
			target: ts.ScriptTarget.ES2023,
			module: ts.ModuleKind.NodeNext,
			moduleResolution: ts.ModuleResolutionKind.NodeNext,
			lib: ["lib.es2023.d.ts", "lib.dom.d.ts"],
			types: [],
			strict: true,
			skipLibCheck: true,
			noEmit: true,
		},
	);
	return ts
		.getPreEmitDiagnostics(program)
		.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
}

const imageSlots = (count: number) =>
	Array.from({ length: count }, () => ({ kind: "image" }));

describe("Studio error code", () => {
	it("exits 1 for STUDIO_ERROR", () => {
		expect(new ShotgraftError("STUDIO_ERROR", "x").exitCode).toBe(1);
	});
});

describe("Studio HTTP names", () => {
	it("matches the routes, headers, and body limit in the contract", () => {
		expect(STUDIO_ROUTES).toEqual({
			page: "/",
			assetsPrefix: "/assets/",
			apiPrefix: "/api/",
			presets: "/api/presets",
			render: "/api/render",
		});
		expect(STUDIO_HEADERS).toEqual({
			token: "X-Shotgraft-Token",
			width: "X-Shotgraft-Width",
			height: "X-Shotgraft-Height",
			durationMs: "X-Shotgraft-Duration-Ms",
		});
		expect(STUDIO_FORM_FIELDS).toEqual({
			spec: "spec",
			slots: "slots",
			image: "image",
		});
		expect(STUDIO_LIMITS.maxBodyBytes).toBe(110_100_480);
	});
});

describe("Studio slot schema", () => {
	it("accepts 0 to 4 slots and rejects 5", () => {
		expect(StudioSlotsSchema.safeParse([]).success).toBe(true);
		expect(StudioSlotsSchema.safeParse(imageSlots(4)).success).toBe(true);
		expect(StudioSlotsSchema.safeParse(imageSlots(5)).success).toBe(false);
	});

	it("limits ansi text to 32768 characters", () => {
		const slot = (length: number) => ({
			kind: "ansi-text",
			text: "a".repeat(length),
		});
		expect(StudioSlotSchema.safeParse(slot(32_768)).success).toBe(true);
		expect(StudioSlotSchema.safeParse(slot(32_769)).success).toBe(false);
	});

	it("limits captions to 120 characters on both kinds", () => {
		for (const base of [{ kind: "image" }, { kind: "ansi-text", text: "" }]) {
			const ok = { ...base, caption: "c".repeat(120) };
			const long = { ...base, caption: "c".repeat(121) };
			expect(StudioSlotSchema.safeParse(ok).success).toBe(true);
			expect(StudioSlotSchema.safeParse(long).success).toBe(false);
		}
	});

	it("rejects missing text, extra keys, and unknown kinds", () => {
		for (const slot of [
			{ kind: "ansi-text" },
			{ kind: "image", path: "C:/secret.png" },
			{ kind: "image", text: "hello" },
			{ kind: "ansi-text", text: "hello", path: "C:/secret.txt" },
			{ kind: "video" },
		]) {
			expect(StudioSlotSchema.safeParse(slot).success).toBe(false);
		}
	});
});

describe("Studio limits match the engine", () => {
	it("repeats the engine's byte, pixel, and text limits", () => {
		expect(STUDIO_LIMITS.maxTextLength).toBe(32_768);
		expect(STUDIO_LIMITS.maxTextLength).toBe(MAX_ANSI_TEXT_LENGTH);
		expect(STUDIO_LIMITS.maxImagePixels).toBe(67_108_864);
		expect(STUDIO_LIMITS.maxImagePixels).toBe(MAX_INPUT_PIXELS);
		expect(STUDIO_LIMITS.maxImageBytes).toBe(26_214_400);
		expect(STUDIO_LIMITS.maxImageBytes).toBe(MAX_INPUT_FILE_BYTES);
	});

	it("agrees with ShotSpecSchema on caption length and slot count", () => {
		const inputs = (count: number, caption = "") =>
			Array.from({ length: count }, () => ({
				kind: "image",
				path: "a.png",
				caption,
			}));
		const accepts = (value: unknown) =>
			ShotSpecSchema.safeParse({ inputs: value }).success;

		expect(STUDIO_LIMITS.maxCaptionLength).toBe(120);
		expect(accepts(inputs(1, "c".repeat(120)))).toBe(true);
		expect(accepts(inputs(1, "c".repeat(121)))).toBe(false);
		expect(STUDIO_LIMITS.maxSlots).toBe(4);
		expect(accepts(inputs(4))).toBe(true);
		expect(accepts(inputs(5))).toBe(false);
	});
});

describe("Browser-safe contracts", () => {
	it("reaches no bare import other than zod", () => {
		expect(
			bareImportsFrom(
				"src/contracts/shot-spec.ts",
				"src/contracts/readme-text.ts",
				"src/studio/contract.ts",
			),
		).toEqual(["zod"]);
	});

	it("type-checks without Node globals such as process and Buffer", () => {
		expect(
			browserTypeErrors(
				"src/contracts/shot-spec.ts",
				"src/contracts/readme-text.ts",
				"src/studio/contract.ts",
			),
		).toEqual([]);
		expect(browserTypeErrors("src/contracts/envelopes.ts")).toContainEqual(
			expect.stringContaining("'process'"),
		);
	}, 30_000);

	it("detects a Node import with the same walker", () => {
		expect(bareImportsFrom("src/contracts/envelopes.ts")).toContain("node:os");
	});

	it("keeps existing import paths pointing at the moved functions", () => {
		expect(canonicalizeShotSpecJson).toBe(readmeText.canonicalizeShotSpecJson);
		expect(generatePictureMarkdown).toBe(readmeText.generatePictureMarkdown);
		expect(escapeXml).toBe(readmeText.escapeXml);
	});
});
