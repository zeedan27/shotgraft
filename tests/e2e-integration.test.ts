import {
	type ChildProcessWithoutNullStreams,
	execFile,
	execFileSync,
	spawn,
} from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type * as ShotgraftApi from "../src/index.js";

const execFileAsync = promisify(execFile);

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SRC_ROOT = path.join(REPO_ROOT, "src");
const DIST_CLI = path.join(REPO_ROOT, "dist", "cli.js");
const DIST_PAGE = path.join(REPO_ROOT, "dist", "studio", "index.html");
const SKILL_PATH = path.join(REPO_ROOT, "skills", "shotgraft", "SKILL.md");

function isDistStale(): boolean {
	if (!fs.existsSync(DIST_CLI) || !fs.existsSync(DIST_PAGE)) return true;
	const distMtime = fs.statSync(DIST_CLI).mtimeMs;
	const stack = [SRC_ROOT];
	while (stack.length > 0) {
		const dir = stack.pop();
		if (!dir) continue;
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			if (entry.isDirectory()) {
				stack.push(full);
			} else if (entry.isFile() && fs.statSync(full).mtimeMs > distMtime) {
				return true;
			}
		}
	}
	return false;
}

const tempDirs: string[] = [];

function makeTempWorkspace(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-e2e-"));
	tempDirs.push(dir);
	return dir;
}

async function makeTempPng(filePath: string, width = 240, height = 140) {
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

interface ExecResult {
	code: number;
	stdout: string;
	stderr: string;
	durationMs: number;
}

async function runCompiledCli(
	args: string[],
	cwd: string,
): Promise<ExecResult> {
	const start = performance.now();
	try {
		const { stdout, stderr } = await execFileAsync(
			process.execPath,
			[DIST_CLI, ...args],
			{ cwd },
		);
		return {
			code: 0,
			stdout,
			stderr,
			durationMs: performance.now() - start,
		};
	} catch (err) {
		const e = err as {
			code?: number;
			stdout?: string;
			stderr?: string;
		};
		return {
			code: typeof e.code === "number" ? e.code : 1,
			stdout: e.stdout ?? "",
			stderr: e.stderr ?? "",
			durationMs: performance.now() - start,
		};
	}
}

beforeAll(() => {
	if (isDistStale()) {
		// tsup empties dist, so the Studio page has to be built again after it.
		for (const args of [
			["exec", "tsup", "--no-dts"],
			["exec", "vite", "build"],
		]) {
			execFileSync("pnpm", args, {
				cwd: REPO_ROOT,
				shell: process.platform === "win32",
				stdio: "pipe",
			});
		}
	}
}, 30_000);

afterEach(() => {
	while (tempDirs.length > 0) {
		const dir = tempDirs.pop();
		if (dir && fs.existsSync(dir)) {
			fs.rmSync(dir, {
				recursive: true,
				force: true,
				maxRetries: 5,
				retryDelay: 50,
			});
		}
	}
});

describe("Compiled-Binary E2E & Agent Skill Suite (Slice 10)", () => {
	it("ships skills/shotgraft/SKILL.md with valid frontmatter and complete tool/CLI/security docs", () => {
		expect(fs.existsSync(SKILL_PATH)).toBe(true);
		const content = fs.readFileSync(SKILL_PATH, "utf8");
		expect(content.startsWith("---\n")).toBe(true);
		expect(content).toMatch(/^name:\s*shotgraft$/m);
		expect(content).toMatch(/^description:\s*.+/m);

		for (const toolName of [
			"frame_screenshot",
			"create_hero_banner",
			"compose_layout",
			"beautify_readme",
			"list_presets",
		]) {
			expect(content).toContain(toolName);
		}

		for (const cmd of ["render", "hero", "presets", "mcp", "install"]) {
			expect(content).toContain(cmd);
		}

		expect(content).toContain("<picture>");
		expect(content).toContain("prefers-color-scheme: dark");
		expect(content).toContain("numOctaves <= 9");
		expect(content).toContain("EXTERNAL_RESOURCE_BLOCKED");
	});

	it("exposes working ESM exports from compiled dist/index.js", async () => {
		const distIndexUrl = pathToFileURL(
			path.join(REPO_ROOT, "dist", "index.js"),
		).href;
		const mod = (await import(distIndexUrl)) as typeof ShotgraftApi;

		expect(mod.listPresets("frame").frame).toHaveLength(13);
		const hero = await mod.renderHeroBanner({
			typography: { title: "E2E", position: "top" },
		});
		expect(hero.width).toBe(1600);
		expect(hero.height).toBe(500);
		expect(hero.pngBuffer.subarray(0, 4).toString("hex")).toBe("89504e47");
	});

	it("emits structured error envelope on stdout and redacted JSON log on stderr for live CLI failures", async () => {
		const tmpDir = makeTempWorkspace();
		const res = await runCompiledCli(
			["render", "../escape.png", "--out", "out.png", "--json"],
			tmpDir,
		);

		expect(res.code).toBe(3);
		const envelope = JSON.parse(res.stdout) as {
			ok: boolean;
			error?: { code: string; message: string };
		};
		expect(envelope.ok).toBe(false);
		expect(envelope.error?.code).toBe("PATH_CONTAINMENT_ERROR");

		const stderrLines = res.stderr
			.trim()
			.split(/\r?\n/)
			.filter((l) => l.length > 0);
		expect(stderrLines.length).toBeGreaterThanOrEqual(1);
		const logEntry = JSON.parse(stderrLines[0] ?? "{}") as {
			level?: string;
			event?: string;
			code?: string;
		};
		expect(logEntry.level).toBe("error");
		expect(logEntry.event).toBe("cli_error");
		expect(logEntry.code).toBe("PATH_CONTAINMENT_ERROR");

		const home = os.homedir();
		if (home.length > 1) {
			expect(res.stderr).not.toContain(home);
			expect(res.stderr).not.toContain(home.replaceAll("\\", "\\\\"));
			expect(res.stderr).not.toContain(home.replaceAll("\\", "/"));
		}
	});

	it("completes a live stdio MCP JSON-RPC roundtrip over compiled dist/cli.js mcp", async () => {
		const tmpDir = makeTempWorkspace();
		await makeTempPng(path.join(tmpDir, "shot.png"));

		const transport = new StdioClientTransport({
			command: process.execPath,
			args: [DIST_CLI, "mcp", "--workspace", tmpDir],
			cwd: tmpDir,
		});
		const client = new Client(
			{ name: "shotgraft-e2e-client", version: "0.1.0" },
			{ capabilities: {} },
		);

		try {
			await client.connect(transport);
			const { tools } = await client.listTools();
			expect(tools).toHaveLength(5);
			const serialized = JSON.stringify(tools);
			expect(Math.ceil(serialized.length / 4)).toBeLessThan(3000);
			expect(serialized).not.toContain('"anyOf"');
			expect(
				tools.find((t) => t.name === "list_presets")?.annotations?.readOnlyHint,
			).toBe(true);

			const presetsRes = await client.callTool({
				name: "list_presets",
				arguments: { category: "frame" },
			});
			expect(presetsRes.isError).not.toBe(true);
			const presetsText = (presetsRes.content as Array<{ text: string }>)[0]
				?.text;
			const parsedPresets = JSON.parse(presetsText ?? "{}") as {
				frame?: unknown[];
			};
			expect(parsedPresets.frame).toHaveLength(13);

			const frameRes = await client.callTool({
				name: "frame_screenshot",
				arguments: {
					inputPath: "shot.png",
					outputPath: "framed.png",
					frame: "macos-dark",
				},
			});
			expect(frameRes.isError).not.toBe(true);
			expect(fs.existsSync(path.join(tmpDir, "framed.png"))).toBe(true);
			expect(fs.existsSync(path.join(tmpDir, "framed.shotspec.json"))).toBe(
				true,
			);

			const badRes = await client.callTool({
				name: "frame_screenshot",
				arguments: {
					inputPath: "../escape.png",
					outputPath: "bad.png",
				},
			});
			expect(badRes.isError).toBe(true);
			const badText =
				(badRes.content as Array<{ text: string }>)[0]?.text ?? "";
			expect(badText).toContain("PATH_CONTAINMENT_ERROR");
			expect(fs.existsSync(path.join(tmpDir, "bad.png"))).toBe(false);
		} finally {
			await client.close();
		}
	});

	it("executes compiled render --sidecar, sidecar replay, --dark-light, and hero commands", async () => {
		const tmpDir = makeTempWorkspace();
		await makeTempPng(path.join(tmpDir, "raw.png"));

		const renderRes = await runCompiledCli(
			[
				"render",
				"raw.png",
				"--out",
				"out/framed.png",
				"--frame",
				"macos-dark",
				"--sidecar",
				"--json",
			],
			tmpDir,
		);
		expect(renderRes.code).toBe(0);
		const framedPath = path.join(tmpDir, "out/framed.png");
		const sidecarPath = path.join(tmpDir, "out/framed.shotspec.json");
		expect(fs.existsSync(framedPath)).toBe(true);
		expect(fs.existsSync(sidecarPath)).toBe(true);
		expect(fs.readFileSync(framedPath).subarray(0, 4).toString("hex")).toBe(
			"89504e47",
		);

		const replayRes = await runCompiledCli(
			[
				"render",
				"out/framed.shotspec.json",
				"--out",
				"out/replayed.png",
				"--json",
			],
			tmpDir,
		);
		expect(replayRes.code).toBe(0);
		expect(
			fs
				.readFileSync(path.join(tmpDir, "out/replayed.png"))
				.subarray(0, 4)
				.toString("hex"),
		).toBe("89504e47");

		const dlRes = await runCompiledCli(
			[
				"render",
				"raw.png",
				"--out",
				"out/readme.png",
				"--dark-light",
				"--json",
			],
			tmpDir,
		);
		expect(dlRes.code).toBe(0);
		const dlJson = JSON.parse(dlRes.stdout) as {
			ok: boolean;
			data: { pictureMarkdown?: string };
		};
		expect(dlJson.ok).toBe(true);
		expect(dlJson.data.pictureMarkdown).toContain("<picture>");
		expect(fs.existsSync(path.join(tmpDir, "out/readme-dark.png"))).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/readme-light.png"))).toBe(true);

		const heroRes = await runCompiledCli(
			[
				"hero",
				"--title",
				"Shotgraft",
				"--badge",
				"v1.0",
				"--out",
				"out/hero.png",
				"--json",
			],
			tmpDir,
		);
		expect(heroRes.code).toBe(0);
		const heroMeta = await sharp(path.join(tmpDir, "out/hero.png")).metadata();
		expect(heroMeta.width).toBe(1600);
		expect(heroMeta.height).toBe(500);
	}, 15_000);

	it("meets cold-start targets for --help, presets --json, and install --dry-run --json", async () => {
		const tmpDir = makeTempWorkspace();
		const maxMs = process.env.CI ? 1000 : 500;

		const help1 = await runCompiledCli(["--help"], tmpDir);
		const help2 = await runCompiledCli(["--help"], tmpDir);
		expect(help1.code).toBe(0);
		expect(help2.code).toBe(0);
		expect(help2.stdout).toContain("shotgraft");
		expect(Math.min(help1.durationMs, help2.durationMs)).toBeLessThanOrEqual(
			maxMs,
		);

		const presets1 = await runCompiledCli(["presets", "--json"], tmpDir);
		const presets2 = await runCompiledCli(["presets", "--json"], tmpDir);
		expect(presets1.code).toBe(0);
		expect(presets2.code).toBe(0);
		expect(
			Math.min(presets1.durationMs, presets2.durationMs),
		).toBeLessThanOrEqual(maxMs);
		const presetsJson = JSON.parse(presets2.stdout) as {
			ok: boolean;
			data: {
				canvas: unknown[];
				frame: unknown[];
				background: unknown[];
				perspective: unknown[];
				shadow: unknown[];
			};
		};
		expect(presetsJson.ok).toBe(true);
		expect(presetsJson.data.canvas).toHaveLength(6);
		expect(presetsJson.data.frame).toHaveLength(13);
		expect(presetsJson.data.background).toHaveLength(7);
		expect(presetsJson.data.perspective).toHaveLength(4);
		expect(presetsJson.data.shadow).toHaveLength(4);

		const install1 = await runCompiledCli(
			["install", "--client", "all", "--dry-run", "--json"],
			tmpDir,
		);
		const install2 = await runCompiledCli(
			["install", "--client", "all", "--dry-run", "--json"],
			tmpDir,
		);
		expect(install1.code).toBe(0);
		expect(install2.code).toBe(0);
		expect(
			Math.min(install1.durationMs, install2.durationMs),
		).toBeLessThanOrEqual(maxMs);
		const installJson = JSON.parse(install2.stdout) as {
			ok: boolean;
			data: { dryRun: boolean; results: unknown[] };
		};
		expect(installJson.ok).toBe(true);
		expect(installJson.data.dryRun).toBe(true);
		expect(installJson.data.results).toHaveLength(8);
	}, 15_000);
});

interface RunningStudio {
	child: ChildProcessWithoutNullStreams;
	url: string;
	exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>;
}

const studios: ChildProcessWithoutNullStreams[] = [];

function startCompiledStudio(cwd: string): Promise<RunningStudio> {
	// warn, so that refused requests are written to stderr.
	const env: NodeJS.ProcessEnv = {
		...process.env,
		SHOTGRAFT_LOG_LEVEL: "warn",
	};
	delete env.SHOTGRAFT_STUDIO_PORT;
	const child = spawn(process.execPath, [DIST_CLI, "studio", "--port", "0"], {
		cwd,
		env,
	});
	studios.push(child);
	const exited: RunningStudio["exited"] = new Promise((resolve) => {
		child.on("exit", (code, signal) => resolve({ code, signal }));
	});
	return new Promise((resolve, reject) => {
		let stdout = "";
		let stderr = "";
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8");
		});
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8");
			const url = /running at (http:\/\/127\.0\.0\.1:\d+)\n/.exec(stdout)?.[1];
			if (url) resolve({ child, url, exited });
		});
		exited.then(({ code }) =>
			reject(new Error(`studio exited with ${code}: ${stderr}`)),
		);
	});
}

function getPage(
	url: string,
	headers: Record<string, string> = {},
): Promise<{ status: number; type: string; body: string }> {
	return new Promise((resolve, reject) => {
		http
			.get(url, { agent: false, headers }, (response) => {
				let body = "";
				response.setEncoding("utf8");
				response.on("data", (chunk) => {
					body += chunk;
				});
				response.on("end", () =>
					resolve({
						status: response.statusCode ?? 0,
						type: response.headers["content-type"] ?? "",
						body,
					}),
				);
			})
			.on("error", reject);
	});
}

describe("Compiled Studio command and page build", () => {
	// Registered after the file's cleanup hook, so it runs first: Windows
	// cannot remove the working directory of a live child.
	afterEach(async () => {
		for (const child of studios.splice(0)) {
			if (child.exitCode === null && child.signalCode === null) {
				const gone = new Promise((resolve) => child.once("exit", resolve));
				child.kill("SIGKILL");
				await gone;
			}
		}
	});

	it("serves the built page and its assets within a second of starting", async () => {
		const tmpDir = makeTempWorkspace();
		const times: number[] = [];
		let url = "";
		let page = "";
		for (let run = 0; run < 2; run++) {
			const start = performance.now();
			const studio = await startCompiledStudio(tmpDir);
			const reply = await getPage(studio.url);
			times.push(performance.now() - start);
			expect(reply.status).toBe(200);
			expect(reply.type).toBe("text/html; charset=utf-8");
			url = studio.url;
			page = reply.body;
		}
		expect(Math.min(...times)).toBeLessThanOrEqual(1000);

		expect(page).toMatch(
			/<meta name="shotgraft-token" content="[A-Za-z0-9_-]{43}"/,
		);
		expect(page).not.toContain("__SHOTGRAFT_TOKEN__");
		expect(page).not.toContain("data:");
		expect(page).not.toContain("<style");
		for (const [, attributes, body] of page.matchAll(
			/<script\b([^>]*)>([\s\S]*?)<\/script>/g,
		)) {
			expect(attributes).toContain("src=");
			expect(body).toBe("");
		}

		const references = [
			...page.matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g),
		].map((match) => match[1] ?? "");
		expect(references.some((reference) => reference.endsWith(".js"))).toBe(
			true,
		);
		const types: Record<string, string> = {
			".js": "text/javascript; charset=utf-8",
			".css": "text/css; charset=utf-8",
			".svg": "image/svg+xml",
			".png": "image/png",
		};
		for (const reference of references) {
			const asset = await getPage(`${url}${reference}`);
			expect([reference, asset.status, asset.type]).toEqual([
				reference,
				200,
				types[path.extname(reference)],
			]);
		}
	}, 15_000);

	// On win32, child.kill ends the process outright, so no handler would run.
	it.skipIf(process.platform === "win32").each(["SIGINT", "SIGTERM"] as const)(
		"stops with exit code 0 on %s",
		async (signal) => {
			const studio = await startCompiledStudio(makeTempWorkspace());
			studio.child.kill(signal);
			expect(await studio.exited).toEqual({ code: 0, signal: null });
		},
	);

	it("keeps serving after the reader of its output has gone", async () => {
		const studio = await startCompiledStudio(makeTempWorkspace());
		studio.child.stdout.destroy();
		studio.child.stderr.destroy();
		for (let attempt = 0; attempt < 5; attempt++) {
			const refused = await getPage(studio.url, {
				Origin: "http://evil.example",
			});
			expect(refused.status).toBe(403);
			// Time for the failed log write to surface in the child.
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		expect((await getPage(studio.url)).status).toBe(200);
		expect(studio.child.exitCode).toBeNull();
	}, 15_000);

	it("packs the built page and its licences, without source maps", () => {
		const output = execFileSync(
			"npm",
			["pack", "--dry-run", "--json", "--ignore-scripts"],
			{
				cwd: REPO_ROOT,
				shell: process.platform === "win32",
				encoding: "utf8",
				stdio: "pipe",
			},
		);
		// npm returns an array; newer versions key the entries by package name.
		const parsed = JSON.parse(output) as
			| { files: { path: string }[] }[]
			| Record<string, { files: { path: string }[] }>;
		const files =
			Object.values(parsed)[0]?.files.map((file) => file.path) ?? [];

		expect(files).toContain("dist/studio/index.html");
		expect(files).toContain("dist/studio/licenses.md");
		expect(
			files.some((file) => /^dist\/studio\/assets\/[^/]+\.js$/.test(file)),
		).toBe(true);
		expect(
			files.filter(
				(file) => file.startsWith("dist/studio/") && file.endsWith(".map"),
			),
		).toEqual([]);
	}, 30_000);
});
