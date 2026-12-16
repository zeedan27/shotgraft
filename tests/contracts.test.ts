import os from "node:os";
import { toJsonSchemaCompat } from "@modelcontextprotocol/sdk/server/zod-json-schema-compat.js";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";
import {
	ERROR_EXIT_CODES,
	errorEnvelope,
	FrameScreenshotInputSchema,
	listPresets,
	logStderr,
	MCP_TOOL_DEFINITIONS,
	okEnvelope,
	ShotgraftError,
	ShotSpecSchema,
} from "../src/index.js";

describe("ShotSpecSchema v1.0", () => {
	it("populates deterministic defaults from an empty object", () => {
		const parsed = ShotSpecSchema.parse({});
		expect(parsed).toEqual({
			schemaVersion: "1.0",
			theme: "dark",
			canvas: {
				preset: "readme-preview",
				padding: 64,
				pixelRatio: 1,
			},
			layout: {
				kind: "single",
				gap: 32,
				columns: 2,
			},
			frame: {
				style: "macos-dark",
				cornerRadius: 16,
				borderRing: true,
			},
			background: {
				preset: "auto-mesh",
				angleDeg: 135,
				patternOpacity: 0.14,
			},
			grain: {
				enabled: true,
				opacity: 0.06,
				baseFrequency: 0.75,
				numOctaves: 3,
				seed: 42,
			},
			shadow: {
				preset: "studio",
				intensity: 1,
			},
			perspective: {
				preset: "none",
			},
		});
	});

	it("enforces grain.numOctaves integer bounds 1..9", () => {
		expect(
			ShotSpecSchema.parse({ grain: { numOctaves: 1 } }).grain.numOctaves,
		).toBe(1);
		expect(
			ShotSpecSchema.parse({ grain: { numOctaves: 9 } }).grain.numOctaves,
		).toBe(9);
		expect(ShotSpecSchema.safeParse({ grain: { numOctaves: 0 } }).success).toBe(
			false,
		);
		expect(
			ShotSpecSchema.safeParse({ grain: { numOctaves: 10 } }).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({ grain: { numOctaves: 22 } }).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({ grain: { numOctaves: 3.5 } }).success,
		).toBe(false);
	});

	it("enforces custom canvas dimensions and 4096x4096 pixelRatio ceiling", () => {
		expect(
			ShotSpecSchema.safeParse({ canvas: { preset: "custom" } }).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({
				canvas: { preset: "custom", width: 2400, height: 1200, pixelRatio: 2 },
			}).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({
				canvas: { preset: "readme-preview", pixelRatio: 2 },
			}).success,
		).toBe(true);
		expect(
			ShotSpecSchema.safeParse({
				canvas: { preset: "custom", width: 319, height: 400 },
			}).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({
				canvas: { preset: "custom", width: 4097, height: 400 },
			}).success,
		).toBe(false);
	});

	it("validates strictly convex perspective.quad with non-zero determinant", () => {
		expect(
			ShotSpecSchema.safeParse({
				perspective: {
					preset: "tilt-left",
					quad: [
						[0.1, 0.1],
						[0.9, 0.15],
						[0.85, 0.9],
						[0.15, 0.85],
					],
				},
			}).success,
		).toBe(true);

		// Self-intersecting bowtie quad
		expect(
			ShotSpecSchema.safeParse({
				perspective: {
					preset: "tilt-left",
					quad: [
						[0.1, 0.1],
						[0.9, 0.9],
						[0.9, 0.1],
						[0.1, 0.9],
					],
				},
			}).success,
		).toBe(false);

		// Concave dart quad
		expect(
			ShotSpecSchema.safeParse({
				perspective: {
					preset: "tilt-left",
					quad: [
						[0.1, 0.1],
						[0.9, 0.1],
						[0.4, 0.4],
						[0.1, 0.9],
					],
				},
			}).success,
		).toBe(false);

		// Collinear / degenerate quad
		expect(
			ShotSpecSchema.safeParse({
				perspective: {
					preset: "tilt-left",
					quad: [
						[0.1, 0.1],
						[0.5, 0.5],
						[0.9, 0.9],
						[0.2, 0.2],
					],
				},
			}).success,
		).toBe(false);

		// Out-of-range coordinate
		expect(
			ShotSpecSchema.safeParse({
				perspective: {
					preset: "tilt-left",
					quad: [
						[-0.1, 0.5],
						[0.9, 0.1],
						[0.9, 0.9],
						[0.1, 0.9],
					],
				},
			}).success,
		).toBe(false);
	});

	it("validates sidecar inputs array bounds and kind requirements", () => {
		expect(
			ShotSpecSchema.safeParse({
				inputs: [{ kind: "image", path: "docs/raw.png" }],
			}).success,
		).toBe(true);
		expect(
			ShotSpecSchema.safeParse({
				inputs: [{ kind: "ansi-text", text: "ok" }],
			}).success,
		).toBe(true);
		expect(
			ShotSpecSchema.safeParse({ inputs: [{ kind: "image" }] }).success,
		).toBe(false);
		expect(
			ShotSpecSchema.safeParse({ inputs: [{ kind: "ansi-text" }] }).success,
		).toBe(false);
		expect(ShotSpecSchema.safeParse({ inputs: [] }).success).toBe(false);
		expect(
			ShotSpecSchema.safeParse({
				inputs: Array.from({ length: 5 }, (_, i) => ({
					kind: "image" as const,
					path: `a${i}.png`,
				})),
			}).success,
		).toBe(false);
	});
});

describe("listPresets", () => {
	it("returns exact preset counts and canvas dimensions", () => {
		const all = listPresets();
		expect(all.canvas).toHaveLength(6);
		expect(all.frame).toHaveLength(13);
		expect(all.background).toHaveLength(7);
		expect(all.perspective).toHaveLength(4);
		expect(all.shadow).toHaveLength(4);

		expect(all.canvas).toContainEqual({
			name: "readme-hero",
			width: 1600,
			height: 500,
		});
		expect(all.canvas).toContainEqual({
			name: "readme-preview",
			width: 1600,
			height: 900,
		});
		expect(all.canvas).toContainEqual({
			name: "og-card",
			width: 1200,
			height: 630,
		});
		expect(all.canvas).toContainEqual({
			name: "bento-2x2",
			width: 1600,
			height: 1000,
		});
		expect(all.canvas).toContainEqual({
			name: "social-x",
			width: 1600,
			height: 900,
		});

		const frameOnly = listPresets("frame");
		expect(Object.keys(frameOnly)).toEqual(["frame"]);
		expect(frameOnly.frame).toHaveLength(13);
	});
});

describe("Error envelopes & stderr logger", () => {
	it("maps error codes to exact exit codes and JSON envelopes", () => {
		expect(ERROR_EXIT_CODES.VALIDATION_ERROR).toBe(2);
		expect(ERROR_EXIT_CODES.UNSUPPORTED_FORMAT).toBe(2);
		expect(ERROR_EXIT_CODES.PATH_CONTAINMENT_ERROR).toBe(3);
		expect(ERROR_EXIT_CODES.EXTERNAL_RESOURCE_BLOCKED).toBe(3);
		expect(ERROR_EXIT_CODES.PIXEL_LIMIT_EXCEEDED).toBe(3);
		expect(ERROR_EXIT_CODES.FILE_NOT_FOUND).toBe(1);
		expect(ERROR_EXIT_CODES.RENDER_ERROR).toBe(1);
		expect(ERROR_EXIT_CODES.INSTALL_ERROR).toBe(1);

		const home = os.homedir();
		const fakeSk = ["sk", "1234567890abcdef1234"].join("-");
		const err = new ShotgraftError(
			"VALIDATION_ERROR",
			`bad input at ${home}/secret`,
			{
				field: "numOctaves",
				token: fakeSk,
			},
		);
		expect(err.exitCode).toBe(2);
		expect(errorEnvelope(err)).toEqual({
			ok: false,
			error: {
				code: "VALIDATION_ERROR",
				message: "bad input at ~/secret",
				details: { field: "numOctaves", token: "[REDACTED]" },
			},
		});
		expect(okEnvelope({ count: 1 })).toEqual({ ok: true, data: { count: 1 } });
	});

	it("writes level-gated redacted JSON lines to stderr sink and protects metadata", () => {
		const lines: string[] = [];
		const home = os.homedir();
		const fakeSk = ["sk", "1234567890abcdef1234"].join("-");
		const prevLevel = process.env.SHOTGRAFT_LOG_LEVEL;
		process.env.SHOTGRAFT_LOG_LEVEL = "warn";
		try {
			logStderr("info", "skip_me", { ok: true }, (chunk) => lines.push(chunk));
			expect(lines).toHaveLength(0);

			logStderr(
				"error",
				"render_failed",
				{
					level: "info",
					event: "spoofed",
					path: `${home}/secret/file.png`,
					token: fakeSk,
					gh: "ghp_1234567890abcdef1234",
					auth: "Bearer super_secret_token_value",
					query:
						"https://example.com/cb?api_key=my_secret_value&token=abc123456",
					cause: new Error(`boom at ${home}/raw.png`),
				},
				(chunk) => lines.push(chunk),
			);
		} finally {
			if (prevLevel === undefined) {
				delete process.env.SHOTGRAFT_LOG_LEVEL;
			} else {
				process.env.SHOTGRAFT_LOG_LEVEL = prevLevel;
			}
		}

		expect(lines).toHaveLength(1);
		const record = JSON.parse(lines[0] ?? "{}") as {
			level: string;
			event: string;
			path: string;
			token: string;
			gh: string;
			auth: string;
			query: string;
			cause: { name: string; message: string };
		};
		expect(record.level).toBe("error");
		expect(record.event).toBe("render_failed");
		expect(record.path).not.toContain(home);
		expect(record.path).toContain("~");
		expect(record.token).toBe("[REDACTED]");
		expect(record.gh).toBe("[REDACTED]");
		expect(record.auth).toBe("[REDACTED]");
		expect(record.query).toBe(
			"https://example.com/cb?api_key=[REDACTED]&token=[REDACTED]",
		);
		expect(record.cause).toEqual({
			name: "Error",
			message: "boom at ~/raw.png",
		});
	});
});

describe("MCP tool definitions (G01-G16 compliance)", () => {
	it("registers exactly 5 G01-G16 compliant tools under 3000 tokens", () => {
		expect(MCP_TOOL_DEFINITIONS).toHaveLength(5);
		expect(MCP_TOOL_DEFINITIONS.map((t) => t.name)).toEqual([
			"frame_screenshot",
			"create_hero_banner",
			"compose_layout",
			"beautify_readme",
			"list_presets",
		]);

		const proseEnumPattern =
			/\b(one of|allowed values|options:|e\.g\.)\b| \| /i;
		const serializedTools = MCP_TOOL_DEFINITIONS.map((tool) => {
			expect(tool.name).toMatch(/^[a-z][a-z0-9_]{1,63}$/);
			expect(tool.description.length).toBeGreaterThanOrEqual(30);
			expect(tool.description.length).toBeLessThanOrEqual(250);

			if (tool.name === "list_presets") {
				expect(tool.annotations.readOnlyHint).toBe(true);
			} else {
				expect(tool.annotations).toEqual({
					readOnlyHint: false,
					destructiveHint: false,
					idempotentHint: true,
					openWorldHint: false,
				});
			}

			const jsonSchema = toJsonSchemaCompat(tool.inputSchema) as {
				type?: string;
				properties?: Record<
					string,
					{ type?: string; description?: string; anyOf?: unknown }
				>;
			};
			expect(jsonSchema.type).toBe("object");
			const props = jsonSchema.properties ?? {};
			for (const [propName, propSchema] of Object.entries(props)) {
				expect(
					propSchema.anyOf,
					`${tool.name}.${propName} must not have anyOf`,
				).toBeUndefined();
				expect(
					typeof propSchema.type,
					`${tool.name}.${propName} missing type`,
				).toBe("string");
				expect(
					(propSchema.description ?? "").length,
					`${tool.name}.${propName} missing description`,
				).toBeGreaterThan(0);
				expect(
					proseEnumPattern.test(propSchema.description ?? ""),
					`${tool.name}.${propName} has prose enum pattern`,
				).toBe(false);
			}
			return {
				name: tool.name,
				description: tool.description,
				inputSchema: jsonSchema,
			};
		});

		const estimatedTokens = Math.ceil(
			JSON.stringify(serializedTools).length / 4,
		);
		expect(estimatedTokens).toBeLessThan(3000);

		expect(
			FrameScreenshotInputSchema.safeParse({ outputPath: "out.png" }).success,
		).toBe(false);
		expect(
			FrameScreenshotInputSchema.safeParse({
				inputPath: "raw.png",
				outputPath: "out.png",
			}).success,
		).toBe(true);
	});
});

describe("CLI presets command", () => {
	it("outputs structured JSON presets, handles bare invocation, and validates flags", async () => {
		const helpOut: string[] = [];
		const helpErr: string[] = [];
		const helpCode = await runCli(["node", "shotgraft"], {
			stdout: (s) => helpOut.push(s),
			stderr: (s) => helpErr.push(s),
		});
		expect(helpCode).toBe(0);

		const out: string[] = [];
		const err: string[] = [];
		const code = await runCli(
			["node", "shotgraft", "presets", "--category", "frame", "--json"],
			{
				stdout: (s) => out.push(s),
				stderr: (s) => err.push(s),
			},
		);

		expect(code).toBe(0);
		expect(err).toHaveLength(0);
		const parsed = JSON.parse(out.join("")) as {
			ok: boolean;
			data: { frame: string[] };
		};
		expect(parsed.ok).toBe(true);
		expect(parsed.data.frame).toHaveLength(13);

		const flagOut: string[] = [];
		const flagErr: string[] = [];
		const flagCode = await runCli(
			["node", "shotgraft", "presets", "--badflag", "--json"],
			{
				stdout: (s) => flagOut.push(s),
				stderr: (s) => flagErr.push(s),
			},
		);
		expect(flagCode).toBe(2);
		expect(flagErr).toHaveLength(0);
		expect(JSON.parse(flagOut.join(""))).toMatchObject({
			ok: false,
			error: { code: "VALIDATION_ERROR" },
		});

		const badOut: string[] = [];
		const badErr: string[] = [];
		const badCode = await runCli(
			["node", "shotgraft", "presets", "--category", "nonexistent", "--json"],
			{
				stdout: (s) => badOut.push(s),
				stderr: (s) => badErr.push(s),
			},
		);
		expect(badCode).toBe(2);
		const badParsed = JSON.parse(badOut.join("")) as {
			ok: boolean;
			error: { code: string };
		};
		expect(badParsed.ok).toBe(false);
		expect(badParsed.error.code).toBe("VALIDATION_ERROR");
	});
});
