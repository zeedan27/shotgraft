import { EventEmitter } from "node:events";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import {
	executeStudioCommand,
	resolveStudioPort,
} from "../src/cli/studio-command.js";
import { runCli } from "../src/cli.js";
import { App } from "../src/studio/client/App.js";

type Deps = Parameters<typeof executeStudioCommand>[1];

let assetsDir: string;

beforeAll(() => {
	assetsDir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-command-"));
	fs.writeFileSync(
		path.join(assetsDir, "index.html"),
		'<!doctype html><meta name="shotgraft-token" content="__SHOTGRAFT_TOKEN__">',
	);
	fs.mkdirSync(path.join(assetsDir, "assets"));
});

afterAll(() => {
	fs.rmSync(assetsDir, { recursive: true, force: true });
});

const running: Promise<void>[] = [];

afterEach(async () => {
	// A failed assertion must not leave a Studio holding the port.
	if (process.listenerCount("SIGINT") > 0) process.emit("SIGINT");
	await Promise.allSettled(running.splice(0));
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
});

async function start(
	options: { port?: string; open?: boolean },
	deps: Partial<Deps> = {},
) {
	let output = "";
	let announced: () => void = () => {};
	const ready = new Promise<void>((resolve) => {
		announced = resolve;
	});
	const done = executeStudioCommand(options, {
		assetsDir,
		env: {},
		stdout: (chunk) => {
			output += chunk;
			announced();
		},
		...deps,
	});
	running.push(done);
	await Promise.race([ready, done]);
	const url = /http:\/\/127\.0\.0\.1:\d+/.exec(output)?.[0] ?? "";
	return { url, done, output: () => output };
}

function get(url: string): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		http
			.get(url, { agent: false }, (response) => {
				let body = "";
				response.setEncoding("utf8");
				response.on("data", (chunk) => {
					body += chunk;
				});
				response.on("end", () =>
					resolve({ status: response.statusCode ?? 0, body }),
				);
			})
			.on("error", reject);
	});
}

function occupyPort(): Promise<{ port: number; release: () => Promise<void> }> {
	return new Promise((resolve) => {
		const server = net.createServer();
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			resolve({
				port: typeof address === "object" && address ? address.port : 0,
				release: () => new Promise((done) => server.close(() => done())),
			});
		});
	});
}

function fakeOpener() {
	const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
	const spawnOpener = vi.fn(() => child);
	return { child, spawnOpener };
}

function captureStderr(): () => string {
	let text = "";
	vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
		text += String(chunk);
		return true;
	});
	return () => text;
}

describe("port choice", () => {
	it.each([
		["5000", { SHOTGRAFT_STUDIO_PORT: "6000" }, 5000],
		["5000", { SHOTGRAFT_STUDIO_PORT: "abc" }, 5000],
		[undefined, { SHOTGRAFT_STUDIO_PORT: "6000" }, 6000],
		[undefined, { SHOTGRAFT_STUDIO_PORT: "" }, 4321],
		[undefined, {}, 4321],
		["0", {}, 0],
		["65535", {}, 65535],
	])("flag %s with env %o gives %i", (flag, env, expected) => {
		expect(resolveStudioPort(flag, env)).toBe(expected);
	});

	it("listens on the environment port when there is no flag", async () => {
		const taken = await occupyPort();
		await taken.release();
		const studio = await start(
			{},
			{ env: { SHOTGRAFT_STUDIO_PORT: String(taken.port) } },
		);
		expect(studio.url).toBe(`http://127.0.0.1:${taken.port}`);
	});

	const invalid = ["", "abc", "80a", "-1", "1.5", "65536", " 80", "0x50"];

	async function runStudio(argv: string[]) {
		let stderr = "";
		const code = await runCli(["node", "shotgraft", "studio", ...argv], {
			stdout: () => {},
			stderr: (chunk) => {
				stderr += chunk;
			},
		});
		return { code, stderr };
	}

	it.each(invalid)("refuses --port %j", async (value) => {
		const result = await runStudio(["--port", value]);
		expect(result.code).toBe(2);
		expect(result.stderr).toContain(
			"[VALIDATION_ERROR] --port must be a whole number from 0 to 65535.",
		);
	});

	it.each(invalid.filter((value) => value !== ""))(
		"refuses SHOTGRAFT_STUDIO_PORT %j",
		async (value) => {
			vi.stubEnv("SHOTGRAFT_STUDIO_PORT", value);
			const result = await runStudio([]);
			expect(result.code).toBe(2);
			expect(result.stderr).toContain(
				"[VALIDATION_ERROR] SHOTGRAFT_STUDIO_PORT must be a whole number from 0 to 65535.",
			);
		},
	);
});

describe("running", () => {
	it("prints the URL, stops on a signal, and leaves no listener behind", async () => {
		const count = () => [
			process.listenerCount("SIGINT"),
			process.listenerCount("SIGTERM"),
			process.stdout.listenerCount("error"),
			process.stderr.listenerCount("error"),
		];
		const before = count();
		for (const signal of ["SIGINT", "SIGTERM"] as const) {
			const studio = await start({ port: "0" });
			expect(studio.output()).toBe(
				`shotgraft Studio is running at ${studio.url}\nPress Ctrl+C to stop.\n`,
			);
			expect(count()).toEqual(before.map((value) => value + 1));
			process.emit(signal);
			// Already gone while closing, so a second Ctrl+C ends the process.
			expect(count().slice(0, 2)).toEqual(before.slice(0, 2));
			await studio.done;
			expect(count()).toEqual(before);
			await expect(get(studio.url)).rejects.toThrow("ECONNREFUSED");
		}
	});

	it("never prints the token", async () => {
		const stderr = captureStderr();
		const studio = await start({ port: "0" });
		const page = (await get(studio.url)).body;
		const token = /content="([^"]*)"/.exec(page)?.[1] ?? "";
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(studio.output()).not.toContain(token);
		expect(stderr()).not.toContain(token);
	});

	it("fails with STUDIO_ERROR when the port is in use", async () => {
		const taken = await occupyPort();
		try {
			await expect(start({ port: String(taken.port) })).rejects.toMatchObject({
				code: "STUDIO_ERROR",
				exitCode: 1,
				message: `Port ${taken.port} is already in use. Choose another with --port <number>.`,
			});
		} finally {
			await taken.release();
		}
	});
});

describe("--open", () => {
	it("reaches the command from the command line", async () => {
		const execute = vi.fn(async () => {});
		vi.doMock("../src/cli/studio-command.js", () => ({
			executeStudioCommand: execute,
		}));
		try {
			const io = { stdout: () => {}, stderr: () => {} };
			const argv = ["node", "shotgraft", "studio", "--port", "5000"];
			expect(await runCli([...argv, "--open"], io)).toBe(0);
			expect(await runCli(argv, io)).toBe(0);
		} finally {
			vi.doUnmock("../src/cli/studio-command.js");
		}
		expect(execute.mock.calls).toEqual([
			[{ port: "5000", open: true }, { stdout: expect.any(Function) }],
			[{ port: "5000" }, { stdout: expect.any(Function) }],
		]);
	});

	const command = {
		// A bare name would run a rundll32.exe planted in the current directory.
		win32: [
			`${process.env.SystemRoot}\\System32\\rundll32.exe`,
			"url.dll,FileProtocolHandler",
		],
		darwin: ["open"],
	}[process.platform as "win32" | "darwin"] ?? ["xdg-open"];

	it("does not start an opener without the flag", async () => {
		const opener = fakeOpener();
		await start({ port: "0" }, { spawnOpener: opener.spawnOpener });
		expect(opener.spawnOpener).not.toHaveBeenCalled();
	});

	it("starts the system opener once with the printed URL", async () => {
		const opener = fakeOpener();
		const studio = await start(
			{ port: "0", open: true },
			{ spawnOpener: opener.spawnOpener },
		);
		const [name, ...leading] = command;
		expect(opener.spawnOpener.mock.calls).toEqual([
			[name, [...leading, studio.url], { detached: true, stdio: "ignore" }],
		]);
		expect(opener.child.unref).toHaveBeenCalledOnce();
	});

	it.each([
		["an error event", "error", new Error("spawn failed")],
		["a nonzero exit", "exit", 3],
	])("logs %s and keeps running", async (_name, event, value) => {
		const stderr = captureStderr();
		const opener = fakeOpener();
		const studio = await start(
			{ port: "0", open: true },
			{ spawnOpener: opener.spawnOpener },
		);
		opener.child.emit(event, value);
		expect(stderr()).toContain('"event":"studio_open_failed"');
		expect((await get(studio.url)).status).toBe(200);
	});

	it("logs an opener that cannot be spawned and keeps running", async () => {
		const stderr = captureStderr();
		const studio = await start(
			{ port: "0", open: true },
			{
				spawnOpener: () => {
					throw new Error("spawn threw");
				},
			},
		);
		expect(stderr()).toContain('"event":"studio_open_failed"');
		expect((await get(studio.url)).status).toBe(200);
	});

	it("stays quiet when the opener succeeds", async () => {
		const stderr = captureStderr();
		const opener = fakeOpener();
		await start({ port: "0", open: true }, { spawnOpener: opener.spawnOpener });
		opener.child.emit("exit", 0);
		expect(stderr()).toBe("");
	});
});

describe("placeholder page", () => {
	it("says the editor is not ready and points at the CLI", () => {
		expect(renderToStaticMarkup(createElement(App))).toBe(
			"<main><h1>shotgraft Studio</h1><p>The editor is not ready yet. Use <code>shotgraft render</code> to make a mockup.</p></main>",
		);
	});
});
