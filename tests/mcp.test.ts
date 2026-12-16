import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createShotgraftMcpServer } from "../src/mcp/index.js";

async function makeTempPng(filePath: string, width = 200, height = 120) {
	const buf = await sharp({
		create: {
			width,
			height,
			channels: 4,
			background: { r: 79, g: 70, b: 229, alpha: 1 },
		},
	})
		.png()
		.toBuffer();
	fs.mkdirSync(path.dirname(filePath), { recursive: true });
	fs.writeFileSync(filePath, buf);
}

describe("Stdio MCP Server (5 G01-G16 Tools)", () => {
	let tmpDir: string;
	let client: Client;
	let closePair: () => Promise<void>;

	beforeEach(async () => {
		tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-mcp-test-"));
		const server = createShotgraftMcpServer({ workspaceRoot: tmpDir });
		client = new Client(
			{ name: "shotgraft-test-client", version: "0.1.0" },
			{ capabilities: {} },
		);
		const [clientTransport, serverTransport] =
			InMemoryTransport.createLinkedPair();
		await Promise.all([
			server.connect(serverTransport),
			client.connect(clientTransport),
		]);
		closePair = async () => {
			await client.close();
			await server.close();
		};
	});

	afterEach(async () => {
		await closePair();
		fs.rmSync(tmpDir, { recursive: true, force: true });
	});

	it("lists exactly 5 G01-G16 compliant tools (< 3000 tokens, zero anyOf, readOnlyHint on list_presets)", async () => {
		const { tools } = await client.listTools();
		expect(tools).toHaveLength(5);
		expect(tools.map((t) => t.name)).toEqual([
			"frame_screenshot",
			"create_hero_banner",
			"compose_layout",
			"beautify_readme",
			"list_presets",
		]);

		const serialized = JSON.stringify(tools);
		const estimatedTokens = Math.ceil(serialized.length / 4);
		expect(estimatedTokens).toBeLessThan(3000);
		expect(serialized).not.toContain('"anyOf"');

		const listTool = tools.find((t) => t.name === "list_presets");
		expect(listTool?.annotations?.readOnlyHint).toBe(true);

		for (const tool of tools) {
			expect(tool.description?.length).toBeGreaterThanOrEqual(30);
			expect(tool.description?.length).toBeLessThanOrEqual(250);
			const props = (
				tool.inputSchema as {
					properties?: Record<string, { type?: string; description?: string }>;
				}
			).properties;
			expect(props).toBeDefined();
			for (const prop of Object.values(props ?? {})) {
				expect(typeof prop.type).toBe("string");
				expect(prop.description?.length).toBeGreaterThan(0);
			}
		}
	});

	it("frame_screenshot works for inputPath and ansiText, and rejects missing both", async () => {
		await makeTempPng(path.join(tmpDir, "raw.png"));

		const imgRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				inputPath: "raw.png",
				outputPath: "out/framed.png",
				frame: "macos-dark",
			},
		});
		expect(imgRes.isError).not.toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/framed.png"))).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/framed.shotspec.json"))).toBe(
			true,
		);

		const ansiRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				ansiText: "\u001b[32mOK\u001b[0m",
				outputPath: "out/term.png",
			},
		});
		expect(ansiRes.isError).not.toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/term.png"))).toBe(true);

		const badRes = await client.callTool({
			name: "frame_screenshot",
			arguments: { outputPath: "out/fail.png" },
		});
		expect(badRes.isError).toBe(true);

		const noSidecarRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				ansiText: "",
				outputPath: "out/no-sidecar.png",
				writeSidecar: false,
			},
		});
		expect(noSidecarRes.isError).not.toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/no-sidecar.png"))).toBe(true);
		expect(
			fs.existsSync(path.join(tmpDir, "out/no-sidecar.shotspec.json")),
		).toBe(false);
	});

	it("create_hero_banner writes 1600x500 PNG and sidecar with sanitized local iconPath", async () => {
		fs.writeFileSync(
			path.join(tmpDir, "logo.svg"),
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#6366f1"/></svg>',
		);

		const res = await client.callTool({
			name: "create_hero_banner",
			arguments: {
				title: "shotgraft",
				subtitle: "Deterministic mockups",
				badge: "v0.1.0",
				iconPath: "logo.svg",
				outputPath: "docs/hero.png",
			},
		});
		expect(res.isError).not.toBe(true);
		const heroBuf = fs.readFileSync(path.join(tmpDir, "docs/hero.png"));
		const meta = await sharp(heroBuf).metadata();
		expect(meta.width).toBe(1600);
		expect(meta.height).toBe(500);
		expect(fs.existsSync(path.join(tmpDir, "docs/hero.shotspec.json"))).toBe(
			true,
		);
	});

	it("compose_layout combines 2 local PNGs into side-by-side PNG and sidecar", async () => {
		await makeTempPng(path.join(tmpDir, "a.png"));
		await makeTempPng(path.join(tmpDir, "b.png"));

		const res = await client.callTool({
			name: "compose_layout",
			arguments: {
				inputPaths: ["a.png", "b.png"],
				outputPath: "docs/compare.png",
				layout: "side-by-side",
			},
		});
		expect(res.isError).not.toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "docs/compare.png"))).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "docs/compare.shotspec.json"))).toBe(
			true,
		);
	});

	it("beautify_readme batch-frames dark/light pairs, hero banners, ignores non-files, and returns <picture> Markdown", async () => {
		await makeTempPng(path.join(tmpDir, "screens/dashboard.png"));
		fs.mkdirSync(path.join(tmpDir, "screens/nested.png"), { recursive: true });

		const res = await client.callTool({
			name: "beautify_readme",
			arguments: {
				inputDir: "screens",
				outputDir: "docs/assets",
				heroTitle: "shotgraft",
				heroSubtitle: "Studio-grade README visuals",
			},
		});
		expect(res.isError).not.toBe(true);
		expect(
			fs.existsSync(path.join(tmpDir, "docs/assets/dashboard-dark.png")),
		).toBe(true);
		expect(
			fs.existsSync(path.join(tmpDir, "docs/assets/dashboard-light.png")),
		).toBe(true);
		expect(
			fs.existsSync(path.join(tmpDir, "docs/assets/dashboard.shotspec.json")),
		).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "docs/assets/hero-dark.png"))).toBe(
			true,
		);
		expect(fs.existsSync(path.join(tmpDir, "docs/assets/hero-light.png"))).toBe(
			true,
		);

		const text = (res.content as Array<{ type: string; text: string }>)[0]
			?.text;
		expect(text).toContain("<picture>");
		expect(text).toContain("prefers-color-scheme: dark");
	});

	it("list_presets returns full and filtered preset catalogs", async () => {
		const res = await client.callTool({
			name: "list_presets",
			arguments: { category: "frame" },
		});
		expect(res.isError).not.toBe(true);
		const text = (res.content as Array<{ type: string; text: string }>)[0]
			?.text;
		const parsed = JSON.parse(text ?? "{}") as { frame?: string[] };
		expect(parsed.frame).toHaveLength(13);
	});

	it("blocks path traversal and external URLs without writing any files", async () => {
		await makeTempPng(path.join(tmpDir, "valid.png"));

		const traversalRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				inputPath: "../escape.png",
				outputPath: "out/never.png",
			},
		});
		expect(traversalRes.isError).toBe(true);
		const traversalText = (
			traversalRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(traversalText).toContain("PATH_CONTAINMENT_ERROR");
		expect(fs.existsSync(path.join(tmpDir, "out/never.png"))).toBe(false);

		const externalRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				inputPath: "https://evil.example/img.png",
				outputPath: "out/never2.png",
			},
		});
		expect(externalRes.isError).toBe(true);
		const externalText = (
			externalRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(externalText).toContain("EXTERNAL_RESOURCE_BLOCKED");
		expect(fs.existsSync(path.join(tmpDir, "out/never2.png"))).toBe(false);
	});

	it("pre-validates outputPath, derived sidecar, and multi-input containment before any disk read", async () => {
		const frameEscapeRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				inputPath: "missing.png",
				outputPath: "../escape.png",
			},
		});
		expect(frameEscapeRes.isError).toBe(true);
		const frameEscapeText = (
			frameEscapeRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(frameEscapeText).toContain("PATH_CONTAINMENT_ERROR");

		const frameReservedRes = await client.callTool({
			name: "frame_screenshot",
			arguments: {
				ansiText: "ok",
				outputPath: "CON.png",
			},
		});
		expect(frameReservedRes.isError).toBe(true);
		const frameReservedText = (
			frameReservedRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(frameReservedText).toContain("PATH_CONTAINMENT_ERROR");

		const heroEscapeRes = await client.callTool({
			name: "create_hero_banner",
			arguments: {
				title: "Demo",
				iconPath: "missing-icon.svg",
				outputPath: "../escape-hero.png",
			},
		});
		expect(heroEscapeRes.isError).toBe(true);
		const heroEscapeText = (
			heroEscapeRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(heroEscapeText).toContain("PATH_CONTAINMENT_ERROR");

		const composeOutEscapeRes = await client.callTool({
			name: "compose_layout",
			arguments: {
				inputPaths: ["missing-a.png", "missing-b.png"],
				outputPath: "../escape-compose.png",
			},
		});
		expect(composeOutEscapeRes.isError).toBe(true);
		const composeOutEscapeText = (
			composeOutEscapeRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(composeOutEscapeText).toContain("PATH_CONTAINMENT_ERROR");

		const composeInEscapeRes = await client.callTool({
			name: "compose_layout",
			arguments: {
				inputPaths: ["missing-a.png", "../escape-b.png"],
				outputPath: "out/ok.png",
			},
		});
		expect(composeInEscapeRes.isError).toBe(true);
		const composeInEscapeText = (
			composeInEscapeRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(composeInEscapeText).toContain("PATH_CONTAINMENT_ERROR");

		const beautifyOutEscapeRes = await client.callTool({
			name: "beautify_readme",
			arguments: {
				inputDir: "missing-dir",
				outputDir: "../escape-dir",
			},
		});
		expect(beautifyOutEscapeRes.isError).toBe(true);
		const beautifyOutEscapeText = (
			beautifyOutEscapeRes.content as Array<{ type: string; text: string }>
		)[0]?.text;
		expect(beautifyOutEscapeText).toContain("PATH_CONTAINMENT_ERROR");
	});

	it("returns clean workspace-relative paths when workspaceRoot traverses a symlink", async () => {
		const realDir = path.join(tmpDir, "real-ws");
		const linkDir = path.join(tmpDir, "link-ws");
		fs.mkdirSync(realDir, { recursive: true });
		fs.symlinkSync(
			realDir,
			linkDir,
			process.platform === "win32" ? "junction" : "dir",
		);

		const server = createShotgraftMcpServer({ workspaceRoot: linkDir });
		const [clientTransport, serverTransport] =
			InMemoryTransport.createLinkedPair();
		const symlinkClient = new Client({
			name: "shotgraft-symlink-test",
			version: "0.1.0",
		});
		await Promise.all([
			server.connect(serverTransport),
			symlinkClient.connect(clientTransport),
		]);

		try {
			const res = await symlinkClient.callTool({
				name: "create_hero_banner",
				arguments: {
					title: "Symlink Workspace",
					outputPath: "hero.png",
				},
			});
			expect(res.isError).not.toBe(true);
			const text = (res.content as Array<{ type: string; text: string }>)[0]
				?.text;
			const parsed = JSON.parse(text ?? "{}") as {
				outputPath: string;
				sidecarPath: string;
			};
			expect(parsed.outputPath).toBe("hero.png");
			expect(parsed.sidecarPath).toBe("hero.shotspec.json");
		} finally {
			await symlinkClient.close();
			await server.close();
		}
	});
});
