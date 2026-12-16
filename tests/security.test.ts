import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	assertFileSizeWithinLimit,
	assertNoExternalResources,
	escapeXml,
	MAX_INPUT_FILE_BYTES,
	readContainedFile,
	readShotSpecSidecar,
	resolveContainedPath,
	sanitizeSvgContent,
	writeFileAtomic,
} from "../src/security/index.js";

function expectErrorCode(fn: () => unknown, expectedCode: string): void {
	let caught: unknown;
	try {
		fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(ShotgraftError);
	expect((caught as ShotgraftError).code).toBe(expectedCode);
}

describe("resolveContainedPath", () => {
	let tmpBase: string;
	let workspace: string;
	let sibling: string;

	beforeEach(() => {
		tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-sec-"));
		workspace = path.join(tmpBase, "app");
		sibling = path.join(tmpBase, "app2");
		fs.mkdirSync(workspace, { recursive: true });
		fs.mkdirSync(sibling, { recursive: true });
		fs.writeFileSync(path.join(sibling, "secret.png"), "outside");
	});

	afterEach(() => {
		fs.rmSync(tmpBase, { recursive: true, force: true });
	});

	it("accepts valid workspace-relative paths", () => {
		const resolved = resolveContainedPath(workspace, "docs/assets/hero.png");
		expect(resolved).toBe(
			path.join(fs.realpathSync(workspace), "docs", "assets", "hero.png"),
		);

		const dotResolved = resolveContainedPath(workspace, "./preview.png");
		expect(dotResolved).toBe(
			path.join(fs.realpathSync(workspace), "preview.png"),
		);

		const rootResolved = resolveContainedPath(workspace, ".", {
			allowRoot: true,
		});
		expect(rootResolved).toBe(fs.realpathSync(workspace));
	});

	it("rejects traversal, absolute paths, sibling prefix, and symlink escapes", () => {
		expectErrorCode(
			() => resolveContainedPath(workspace, "../app2/secret.png"),
			"PATH_CONTAINMENT_ERROR",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "a/../../app2/secret.png"),
			"PATH_CONTAINMENT_ERROR",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, path.join(workspace, "raw.png")),
			"PATH_CONTAINMENT_ERROR",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "/etc/passwd"),
			"PATH_CONTAINMENT_ERROR",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "C:\\Windows\\win.ini"),
			"PATH_CONTAINMENT_ERROR",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "."),
			"PATH_CONTAINMENT_ERROR",
		);

		// Symlink / junction escape outside workspace
		const linkPath = path.join(workspace, "escaped-dir");
		fs.symlinkSync(
			sibling,
			linkPath,
			process.platform === "win32" ? "junction" : "dir",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "escaped-dir/secret.png"),
			"PATH_CONTAINMENT_ERROR",
		);

		// Dangling symlink / junction pointing to non-existent outside directory
		const danglingTarget = path.join(sibling, "nonexistent-sub");
		const danglingLink = path.join(workspace, "dangling-dir");
		fs.symlinkSync(
			danglingTarget,
			danglingLink,
			process.platform === "win32" ? "junction" : "dir",
		);
		expectErrorCode(
			() => resolveContainedPath(workspace, "dangling-dir/out.png"),
			"PATH_CONTAINMENT_ERROR",
		);
	});

	it("rejects Windows reserved names, trailing dots/spaces, ADS, and control chars", () => {
		for (const bad of [
			"CON",
			"NUL.png",
			"com1",
			"LPT9.txt",
			"sub/aux.svg",
			"file.",
			"file ",
			"file.png:hidden",
			"a\0b.png",
			"",
			"   ",
		]) {
			expectErrorCode(
				() => resolveContainedPath(workspace, bad),
				"PATH_CONTAINMENT_ERROR",
			);
		}
	});

	it("blocks external URLs with EXTERNAL_RESOURCE_BLOCKED", () => {
		for (const url of [
			"https://evil.com/x.png",
			"http://127.0.0.1/a.png",
			"file:///etc/passwd",
		]) {
			expectErrorCode(
				() => resolveContainedPath(workspace, url),
				"EXTERNAL_RESOURCE_BLOCKED",
			);
		}
	});
});

describe("input-guard", () => {
	it("sanitizes clean SVG and blocks XXE, scripts, foreignObject, events, and external refs", () => {
		const clean =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g"><stop offset="0%" stop-color="#fff"/></linearGradient></defs><circle cx="12" cy="12" r="10" fill="url(#g)"/></svg>';
		expect(sanitizeSvgContent(clean)).toBe(clean);

		for (const evil of [
			'<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"><svg></svg>',
			'<!ENTITY xxe SYSTEM "file:///etc/passwd"><svg></svg>',
			"<svg><script>alert(1)</script></svg>",
			"<svg><foreignObject><div>hi</div></foreignObject></svg>",
			'<svg onload="alert(1)"><rect/></svg>',
			'<svg><image href="https://evil.com/x.png"/></svg>',
			"<svg><image href=https://evil.com/x.png/></svg>",
			'<svg><image xlink:href="http://evil.com/x.png"/></svg>',
			'<svg><image href="//evil.com/x.png"/></svg>',
			'<svg><image href="/etc/passwd"/></svg>',
			'<svg><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
			'<svg><image href="&#106;avascript:alert(1)"/></svg>',
			'<svg><image href="https&#58;//evil.com/x.png"/></svg>',
			'<svg style="background:url(https://evil.com/bg.png)"></svg>',
			'<svg><style>@import "https://evil.com/a.css";</style></svg>',
			'<svg><animate attributeName="href" to="https://evil.com/x.png"/></svg>',
			'<svg><a href="javascript:alert(1)"><rect/></a></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"><animate id="a>b" attributeName="href" to="data:image/svg+xml,evil"/></svg>',
			'<svg xmlns="http://www.w3.org/2000/svg"><style>@im\\port "//evil.com/x.css";</style></svg>',
		]) {
			expectErrorCode(
				() => sanitizeSvgContent(evil),
				"EXTERNAL_RESOURCE_BLOCKED",
			);
		}

		expectErrorCode(
			() =>
				sanitizeSvgContent("<!-- <svg> --><html><body>not svg</body></html>"),
			"UNSUPPORTED_FORMAT",
		);
		expectErrorCode(
			() => assertNoExternalResources("https://example.com/a.png"),
			"EXTERNAL_RESOURCE_BLOCKED",
		);
	});

	it("enforces 25 MB input file size limit and escapes XML deterministically", () => {
		expect(() => assertFileSizeWithinLimit(MAX_INPUT_FILE_BYTES)).not.toThrow();
		expectErrorCode(
			() => assertFileSizeWithinLimit(MAX_INPUT_FILE_BYTES + 1),
			"PIXEL_LIMIT_EXCEEDED",
		);
		expect(escapeXml(`a & b < c > "d" 'e'`)).toBe(
			"a &amp; b &lt; c &gt; &quot;d&quot; &#39;e&#39;",
		);
	});
});

describe("atomic-fs", () => {
	let tmpBase: string;
	let workspace: string;

	beforeEach(() => {
		tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-fs-"));
		workspace = path.join(tmpBase, "ws");
		fs.mkdirSync(workspace, { recursive: true });
	});

	afterEach(() => {
		fs.rmSync(tmpBase, { recursive: true, force: true });
	});

	it("writes files atomically and cleans up temp files on failure", () => {
		const target = path.join(workspace, "nested", "out.txt");
		writeFileAtomic(target, "first-version");
		expect(fs.readFileSync(target, "utf8")).toBe("first-version");
		expect(
			fs
				.readdirSync(path.dirname(target))
				.filter((n) => n.includes(".shotgraft-tmp-")),
		).toHaveLength(0);

		writeFileAtomic(target, "second-version");
		expect(fs.readFileSync(target, "utf8")).toBe("second-version");

		// Failing rename (target is an existing directory) cleans up sibling temp file
		const dirTarget = path.join(workspace, "existing-dir");
		fs.mkdirSync(dirTarget);
		expect(() => writeFileAtomic(dirTarget, "should-fail")).toThrow();
		expect(
			fs.readdirSync(workspace).filter((n) => n.includes(".shotgraft-tmp-")),
		).toHaveLength(0);
		expect(fs.statSync(dirTarget).isDirectory()).toBe(true);
	});

	it("reads contained files with size/existence checks and validates untrusted sidecars", () => {
		expectErrorCode(
			() => readContainedFile(workspace, "missing.png"),
			"FILE_NOT_FOUND",
		);

		fs.mkdirSync(path.join(workspace, "subdir"));
		expectErrorCode(
			() => readContainedFile(workspace, "subdir"),
			"VALIDATION_ERROR",
		);

		const rawPath = path.join(workspace, "raw.bin");
		fs.writeFileSync(rawPath, Buffer.alloc(64, 7));
		expect(readContainedFile(workspace, "raw.bin").length).toBe(64);
		expectErrorCode(
			() => readContainedFile(workspace, "raw.bin", 32),
			"PIXEL_LIMIT_EXCEEDED",
		);

		const validSidecar = path.join(workspace, "hero.shotspec.json");
		fs.writeFileSync(
			validSidecar,
			JSON.stringify({ schemaVersion: "1.0", theme: "light" }),
		);
		const parsed = readShotSpecSidecar(workspace, "hero.shotspec.json");
		expect(parsed.theme).toBe("light");
		expect(parsed.grain.numOctaves).toBe(3);

		const badSidecar = path.join(workspace, "bad.shotspec.json");
		fs.writeFileSync(
			badSidecar,
			JSON.stringify({ schemaVersion: "1.0", grain: { numOctaves: 22 } }),
		);
		expectErrorCode(
			() => readShotSpecSidecar(workspace, "bad.shotspec.json"),
			"VALIDATION_ERROR",
		);

		const corruptSidecar = path.join(workspace, "corrupt.shotspec.json");
		fs.writeFileSync(corruptSidecar, "{not valid json");
		expectErrorCode(
			() => readShotSpecSidecar(workspace, "corrupt.shotspec.json"),
			"VALIDATION_ERROR",
		);

		const hugeCanvasSidecar = path.join(workspace, "huge-canvas.shotspec.json");
		fs.writeFileSync(
			hugeCanvasSidecar,
			JSON.stringify({
				schemaVersion: "1.0",
				canvas: { preset: "custom", width: 2400, height: 1200, pixelRatio: 2 },
			}),
		);
		expectErrorCode(
			() => readShotSpecSidecar(workspace, "huge-canvas.shotspec.json"),
			"PIXEL_LIMIT_EXCEEDED",
		);
	});
});
