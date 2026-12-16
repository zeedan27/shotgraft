import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";

async function makeTempPng(filePath: string, width = 200, height = 120) {
	const buf = await sharp({
		create: {
			width,
			height,
			channels: 4,
			background: { r: 59, g: 130, b: 246, alpha: 1 },
		},
	})
		.png()
		.toBuffer();
	fs.mkdirSync(path.dirname(filePath), { recursive: true });
	fs.writeFileSync(filePath, buf);
}

function captureIo() {
	let stdout = "";
	let stderr = "";
	return {
		io: {
			stdout: (chunk: string) => {
				stdout += chunk;
			},
			stderr: (chunk: string) => {
				stderr += chunk;
			},
		},
		getStdout: () => stdout,
		getStderr: () => stderr,
	};
}

describe("CLI Render & Hero Commands", () => {
	let tmpDir: string;

	beforeEach(() => {
		tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-cli-test-"));
	});

	afterEach(() => {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	});

	it("renders single image with --sidecar and replays .shotspec.json deterministically", async () => {
		await makeTempPng(path.join(tmpDir, "raw.png"));

		const cap1 = captureIo();
		const code1 = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"raw.png",
				"--out",
				"out/framed.png",
				"--frame",
				"macos-dark",
				"--sidecar",
				"--json",
			],
			cap1.io,
			tmpDir,
		);
		expect(code1).toBe(0);
		const env1 = JSON.parse(cap1.getStdout()) as {
			ok: boolean;
			data: { outputPath: string; sidecarPath: string; paletteStops: string[] };
		};
		expect(env1.ok).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/framed.png"))).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/framed.shotspec.json"))).toBe(
			true,
		);

		const cap2 = captureIo();
		const code2 = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"out/framed.shotspec.json",
				"--out",
				"out/replayed.png",
				"--json",
			],
			cap2.io,
			tmpDir,
		);
		expect(code2).toBe(0);
		const env2 = JSON.parse(cap2.getStdout()) as {
			ok: boolean;
			data: { width: number; height: number; paletteStops: string[] };
		};
		expect(env2.ok).toBe(true);
		expect(env2.data.paletteStops).toEqual(env1.data.paletteStops);
		expect(fs.existsSync(path.join(tmpDir, "out/replayed.png"))).toBe(true);
	});

	it("composes multiple images via shotgraft render a.png b.png", async () => {
		await makeTempPng(path.join(tmpDir, "a.png"));
		await makeTempPng(path.join(tmpDir, "b.png"));

		const cap = captureIo();
		const code = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"a.png",
				"b.png",
				"--out",
				"out/compare.png",
				"--json",
			],
			cap.io,
			tmpDir,
		);
		expect(code).toBe(0);
		const env = JSON.parse(cap.getStdout()) as { ok: boolean };
		expect(env.ok).toBe(true);
		expect(fs.existsSync(path.join(tmpDir, "out/compare.png"))).toBe(true);
	});

	it("renders --dark-light pair and returns GitHub <picture> Markdown", async () => {
		await makeTempPng(path.join(tmpDir, "raw.png"));

		const cap = captureIo();
		const code = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"raw.png",
				"--out",
				"docs/preview.png",
				"--dark-light",
				"--json",
			],
			cap.io,
			tmpDir,
		);
		expect(code).toBe(0);
		const env = JSON.parse(cap.getStdout()) as {
			ok: boolean;
			data: { pictureMarkdown: string };
		};
		expect(env.ok).toBe(true);
		expect(env.data.pictureMarkdown).toContain("<picture>");
		expect(fs.existsSync(path.join(tmpDir, "docs/preview-dark.png"))).toBe(
			true,
		);
		expect(fs.existsSync(path.join(tmpDir, "docs/preview-light.png"))).toBe(
			true,
		);
		expect(fs.existsSync(path.join(tmpDir, "docs/preview.shotspec.json"))).toBe(
			true,
		);
	});

	it("renders 1600x500 hero banner with sanitized SVG icon and --sidecar", async () => {
		fs.writeFileSync(
			path.join(tmpDir, "logo.svg"),
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="#6366f1"/></svg>',
		);

		const cap = captureIo();
		const code = await runCli(
			[
				"node",
				"shotgraft",
				"hero",
				"--title",
				"shotgraft",
				"--subtitle",
				"Local mockups",
				"--badge",
				"v0.1.0",
				"--icon",
				"logo.svg",
				"--out",
				"docs/hero.png",
				"--sidecar",
				"--json",
			],
			cap.io,
			tmpDir,
		);
		expect(code).toBe(0);
		const heroBuf = fs.readFileSync(path.join(tmpDir, "docs/hero.png"));
		const meta = await sharp(heroBuf).metadata();
		expect(meta.width).toBe(1600);
		expect(meta.height).toBe(500);
		expect(fs.existsSync(path.join(tmpDir, "docs/hero.shotspec.json"))).toBe(
			true,
		);
	});

	it("returns exact exit codes (1, 2, 3) and error envelopes for invalid/unsafe inputs", async () => {
		// Exit 1: FILE_NOT_FOUND
		const capMissing = captureIo();
		const codeMissing = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"missing.png",
				"--out",
				"out/x.png",
				"--json",
			],
			capMissing.io,
			tmpDir,
		);
		expect(codeMissing).toBe(1);
		expect(
			(JSON.parse(capMissing.getStdout()) as { error: { code: string } }).error
				.code,
		).toBe("FILE_NOT_FOUND");

		// Exit 2: VALIDATION_ERROR
		await makeTempPng(path.join(tmpDir, "raw.png"));
		const capBadFrame = captureIo();
		const codeBadFrame = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"raw.png",
				"--frame",
				"invalid-frame",
				"--out",
				"out/x.png",
				"--json",
			],
			capBadFrame.io,
			tmpDir,
		);
		expect(codeBadFrame).toBe(2);
		expect(
			(JSON.parse(capBadFrame.getStdout()) as { error: { code: string } }).error
				.code,
		).toBe("VALIDATION_ERROR");

		// Exit 3: PATH_CONTAINMENT_ERROR
		const capTraversal = captureIo();
		const codeTraversal = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"../escape.png",
				"--out",
				"out/x.png",
				"--json",
			],
			capTraversal.io,
			tmpDir,
		);
		expect(codeTraversal).toBe(3);
		expect(
			(JSON.parse(capTraversal.getStdout()) as { error: { code: string } })
				.error.code,
		).toBe("PATH_CONTAINMENT_ERROR");

		// Exit 3: EXTERNAL_RESOURCE_BLOCKED (URL)
		const capExternal = captureIo();
		const codeExternal = await runCli(
			[
				"node",
				"shotgraft",
				"render",
				"https://evil.example/a.png",
				"--out",
				"out/x.png",
				"--json",
			],
			capExternal.io,
			tmpDir,
		);
		expect(codeExternal).toBe(3);
		expect(
			(JSON.parse(capExternal.getStdout()) as { error: { code: string } }).error
				.code,
		).toBe("EXTERNAL_RESOURCE_BLOCKED");

		// Exit 3: EXTERNAL_RESOURCE_BLOCKED (malicious SVG icon)
		fs.writeFileSync(
			path.join(tmpDir, "evil.svg"),
			'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
		);
		const capEvilIcon = captureIo();
		const codeEvilIcon = await runCli(
			[
				"node",
				"shotgraft",
				"hero",
				"--title",
				"Demo",
				"--icon",
				"evil.svg",
				"--out",
				"out/hero.png",
				"--json",
			],
			capEvilIcon.io,
			tmpDir,
		);
		expect(codeEvilIcon).toBe(3);
		expect(
			(JSON.parse(capEvilIcon.getStdout()) as { error: { code: string } }).error
				.code,
		).toBe("EXTERNAL_RESOURCE_BLOCKED");
	});

	it("pre-validates --out and derived paths before reading inputs across render, sidecar replay, --dark-light, and hero", async () => {
		const assertExit3Containment = async (argv: string[]) => {
			const cap = captureIo();
			const code = await runCli(["node", "shotgraft", ...argv], cap.io, tmpDir);
			expect(code).toBe(3);
			expect(
				(JSON.parse(cap.getStdout()) as { error: { code: string } }).error.code,
			).toBe("PATH_CONTAINMENT_ERROR");
		};

		await assertExit3Containment([
			"render",
			"missing.png",
			"--out",
			"../escape.png",
			"--json",
		]);

		await assertExit3Containment([
			"render",
			"missing.shotspec.json",
			"--out",
			"../escape.png",
			"--sidecar",
			"--json",
		]);

		await assertExit3Containment([
			"render",
			"missing.png",
			"--out",
			"../escape.png",
			"--dark-light",
			"--json",
		]);

		await assertExit3Containment([
			"render",
			"missing.png",
			"--out",
			"bad.",
			"--dark-light",
			"--json",
		]);

		await assertExit3Containment([
			"render",
			"missing-a.png",
			"../escape-b.png",
			"--out",
			"out/ok.png",
			"--json",
		]);

		await assertExit3Containment([
			"hero",
			"--title",
			"Demo",
			"--icon",
			"missing-icon.svg",
			"--out",
			"../escape-hero.png",
			"--sidecar",
			"--json",
		]);

		fs.writeFileSync(
			path.join(tmpDir, "bad-inputs.shotspec.json"),
			JSON.stringify({
				schemaVersion: "1.0",
				inputs: [
					{ kind: "image", path: "missing-a.png" },
					{ kind: "image", path: "../escape-b.png" },
				],
			}),
		);
		await assertExit3Containment([
			"render",
			"bad-inputs.shotspec.json",
			"--out",
			"out/replayed.png",
			"--json",
		]);
	});
});
