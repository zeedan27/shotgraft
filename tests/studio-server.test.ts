import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import { checkRequest } from "../src/studio/server/request-guard.js";
import { startStudioServer } from "../src/studio/server/server.js";

const failure = vi.hoisted(() => ({ presets: false }));
vi.mock("../src/contracts/shot-spec.js", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("../src/contracts/shot-spec.js")>();
	return {
		...original,
		listPresets: () => {
			if (failure.presets) throw new Error("private failure detail");
			return original.listPresets();
		},
	};
});

const PAGE =
	'<!doctype html><meta name="shotgraft-token" content="__SHOTGRAFT_TOKEN__"><p>studio</p>';
const SECRET = "top-secret-file-content";
const COMMON_HEADERS = {
	"cache-control": "no-store",
	"x-content-type-options": "nosniff",
	"referrer-policy": "no-referrer",
	"content-security-policy":
		"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

type Studio = Awaited<ReturnType<typeof startStudioServer>>;

interface Reply {
	status: number;
	headers: http.IncomingHttpHeaders;
	body: string;
}

const tempDirs: string[] = [];

function makeAssetsDir(
	options: { page?: string | null; files?: Record<string, string> } = {},
): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-studio-"));
	tempDirs.push(dir);
	const page = options.page === undefined ? PAGE : options.page;
	if (page !== null) fs.writeFileSync(path.join(dir, "index.html"), page);
	fs.writeFileSync(path.join(dir, "secret.txt"), SECRET);
	fs.mkdirSync(path.join(dir, "assets"));
	const files = options.files ?? { "app.js": "console.log(1);" };
	for (const [name, content] of Object.entries(files)) {
		fs.writeFileSync(path.join(dir, "assets", name), content);
	}
	return dir;
}

function send(
	port: number,
	requestPath: string,
	options: { method?: string; headers?: Record<string, string> } = {},
): Promise<Reply> {
	return new Promise((resolve, reject) => {
		const request = http.request(
			{
				host: "127.0.0.1",
				port,
				path: requestPath,
				method: options.method ?? "GET",
				headers: options.headers ?? {},
				agent: false,
			},
			(response) => {
				const chunks: Buffer[] = [];
				response.on("data", (chunk: Buffer) => chunks.push(chunk));
				response.on("end", () =>
					resolve({
						status: response.statusCode ?? 0,
						headers: response.headers,
						body: Buffer.concat(chunks).toString("utf8"),
					}),
				);
			},
		);
		request.on("error", reject);
		request.end();
	});
}

// For requests node:http would rewrite or refuse to send.
function sendRaw(
	port: number,
	requestLine: string,
	headerLines: string[],
): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		const socket = net.connect(port, "127.0.0.1");
		let text = "";
		socket.setEncoding("utf8");
		socket.on("data", (chunk) => {
			text += chunk;
		});
		socket.on("error", reject);
		socket.on("end", () => {
			resolve({
				status: Number(text.split(" ")[1]),
				body: text.slice(text.indexOf("\r\n\r\n") + 4),
			});
		});
		socket.write(
			`${[requestLine, ...headerLines, "Connection: close"].join("\r\n")}\r\n\r\n`,
		);
	});
}

function canConnect(host: string, port: number): Promise<boolean> {
	return new Promise((resolve) => {
		const socket = net.connect({ host, port });
		const finish = (connected: boolean) => {
			socket.destroy();
			resolve(connected);
		};
		socket.setTimeout(2000, () => finish(false));
		socket.on("connect", () => finish(true));
		socket.on("error", () => finish(false));
	});
}

function portOf(studio: Studio): number {
	return Number(new URL(studio.url).port);
}

function tokenOf(page: string): string {
	return (
		/<meta name="shotgraft-token" content="([^"]*)">/.exec(page)?.[1] ?? ""
	);
}

async function startError(port: number, assetsDir: string) {
	try {
		const studio = await startStudioServer({ port, assetsDir });
		await studio.close();
	} catch (error) {
		if (error instanceof ShotgraftError) return error;
		throw error;
	}
	throw new Error("expected startStudioServer to fail");
}

let studio: Studio;
let port: number;
let token: string;
let assetsDir: string;

beforeAll(async () => {
	assetsDir = makeAssetsDir({
		files: {
			"app.js": "console.log(1);",
			"app.css": "p{}",
			"icon.svg": "<svg/>",
			"shot.png": "png",
			"font.woff2": "font",
			"font.woff": "old font",
			"OFL.txt": "licence",
		},
	});
	studio = await startStudioServer({ port: 0, assetsDir });
	port = portOf(studio);
	token = tokenOf((await send(port, "/")).body);
});

afterAll(async () => {
	await studio?.close();
	for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

describe("static files and headers", () => {
	it("serves the page with a fresh session token", async () => {
		expect(studio.url).toBe(`http://127.0.0.1:${port}`);
		const reply = await send(port, "/?x=1");
		expect(reply.status).toBe(200);
		expect(reply.headers["content-type"]).toBe("text/html; charset=utf-8");
		expect(reply.headers["content-length"]).toBe(
			String(Buffer.byteLength(reply.body)),
		);
		expect(tokenOf(reply.body)).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(reply.body).not.toContain("__SHOTGRAFT_TOKEN__");

		const other = await startStudioServer({ port: 0, assetsDir });
		try {
			const otherPage = await send(portOf(other), "/");
			expect(tokenOf(otherPage.body)).toMatch(/^[A-Za-z0-9_-]{43}$/);
			expect(tokenOf(otherPage.body)).not.toBe(token);
		} finally {
			await other.close();
		}
	});

	it.each([
		["app.js", "text/javascript; charset=utf-8", "console.log(1);"],
		["app.css", "text/css; charset=utf-8", "p{}"],
		["icon.svg", "image/svg+xml", "<svg/>"],
		["shot.png", "image/png", "png"],
		["font.woff2", "font/woff2", "font"],
		["font.woff", "font/woff", "old font"],
		["OFL.txt", "text/plain; charset=utf-8", "licence"],
	])("serves /assets/%s", async (name, contentType, body) => {
		const reply = await send(port, `/assets/${name}`);
		expect(reply.status).toBe(200);
		expect(reply.headers["content-type"]).toBe(contentType);
		expect(reply.body).toBe(body);
	});

	it("sends the security headers, and no CORS header, on every response", async () => {
		const auth = { "X-Shotgraft-Token": token };
		const origin = `http://127.0.0.1:${port}`;
		const replies = [
			await send(port, "/"),
			await send(port, "/assets/app.js"),
			await send(port, "/api/presets", { headers: auth }),
			await send(port, "/api/presets"),
			await send(port, "/nope"),
			await send(port, "/", { method: "PUT", headers: { Origin: origin } }),
			await send(port, "/api/presets", {
				method: "OPTIONS",
				headers: {
					Origin: "http://evil.example",
					"Access-Control-Request-Method": "GET",
				},
			}),
		];
		expect(replies.map((reply) => reply.status)).toEqual([
			200, 200, 200, 403, 404, 405, 403,
		]);
		for (const reply of replies) {
			expect(reply.headers).toMatchObject(COMMON_HEADERS);
			expect(reply.headers["content-length"]).toBeDefined();
			expect(
				Object.keys(reply.headers).filter((name) =>
					name.startsWith("access-control-"),
				),
			).toEqual([]);
		}
	});

	it("accepts only POST on the render route", async () => {
		const reply = await send(port, "/api/render", {
			headers: { "X-Shotgraft-Token": token },
		});
		expect(reply.status).toBe(405);
		expect(reply.headers.allow).toBe("POST");
		expect(JSON.parse(reply.body)).toEqual({
			ok: false,
			error: {
				code: "VALIDATION_ERROR",
				message: "This route only accepts POST.",
			},
		});
	});
});

describe("Host check", () => {
	it("refuses a missing Host", async () => {
		const reply = await sendRaw(port, "GET / HTTP/1.1", []);
		expect(reply.status).toBe(403);
		expect(JSON.parse(reply.body)).toEqual({
			ok: false,
			error: {
				code: "STUDIO_ERROR",
				message:
					"This request did not come from the open Studio page. Reload the page and try again.",
			},
		});
	});

	it("refuses a duplicate Host", async () => {
		const line = `Host: 127.0.0.1:${port}`;
		const reply = await sendRaw(port, "GET / HTTP/1.1", [line, line]);
		expect(reply.status).toBe(403);
	});

	it("refuses other host names and ports", async () => {
		const hosts = [
			"evil.example",
			`127.0.0.1:${port + 1}`,
			"127.0.0.1",
			`127.0.0.1.evil.example:${port}`,
		];
		for (const host of hosts) {
			const reply = await send(port, "/", { headers: { Host: host } });
			expect([host, reply.status]).toEqual([host, 403]);
		}
	});

	it("accepts localhost with the port", async () => {
		const reply = await send(port, "/", {
			headers: { Host: `localhost:${port}` },
		});
		expect(reply.status).toBe(200);
	});

	it("accepts a bare host name on port 80 only", () => {
		for (const host of ["127.0.0.1", "localhost"]) {
			const request = {
				method: "GET",
				url: "/",
				headers: { host },
				rawHeaders: ["hOsT", host],
			};
			expect(checkRequest(request, { port: 80, token: "t" })).toBeNull();
			expect(checkRequest(request, { port: 4321, token: "t" })).toBe("host");
		}
	});
});

describe("Origin check", () => {
	it("refuses any other Origin on GET", async () => {
		const origins = [
			"http://evil.example",
			"null",
			`https://127.0.0.1:${port}`,
			`http://127.0.0.1:${port + 1}`,
			`http://localhost:${port}`,
		];
		for (const origin of origins) {
			const reply = await send(port, "/", { headers: { Origin: origin } });
			expect([origin, reply.status]).toEqual([origin, 403]);
		}
	});

	it("accepts a matching Origin on GET", async () => {
		const reply = await send(port, "/", {
			headers: { Origin: `http://127.0.0.1:${port}` },
		});
		expect(reply.status).toBe(200);
	});

	it("requires Origin on POST, then checks the method", async () => {
		const auth = { "X-Shotgraft-Token": token };
		const without = await send(port, "/api/presets", {
			method: "POST",
			headers: auth,
		});
		expect(without.status).toBe(403);
		const put = await send(port, "/", { method: "PUT" });
		expect(put.status).toBe(403);
		const reply = await send(port, "/api/presets", {
			method: "POST",
			headers: { ...auth, Origin: `http://127.0.0.1:${port}` },
		});
		expect(reply.status).toBe(405);
		expect(reply.headers.allow).toBe("GET");
		expect(JSON.parse(reply.body).error.code).toBe("VALIDATION_ERROR");
	});
});

describe("token check", () => {
	it("refuses a missing or wrong token", async () => {
		const attempts: [string, Record<string, string>][] = [
			["/api/presets", {}],
			["/api/presets", { "X-Shotgraft-Token": "A".repeat(43) }],
			["/api/presets", { "X-Shotgraft-Token": "short" }],
			[`/api/presets?X-Shotgraft-Token=${token}&token=${token}`, {}],
		];
		for (const [url, headers] of attempts) {
			const reply = await send(port, url, { headers });
			expect(reply.status).toBe(403);
		}
	});

	it("returns the preset catalog for the right token", async () => {
		const reply = await send(port, "/api/presets", {
			headers: { "X-Shotgraft-Token": token },
		});
		expect(reply.status).toBe(200);
		expect(reply.headers["content-type"]).toBe(
			"application/json; charset=utf-8",
		);
		const body = JSON.parse(reply.body);
		expect(body.ok).toBe(true);
		expect(body.data.canvas).toContainEqual({
			name: "readme-hero",
			width: 1600,
			height: 500,
		});
	});

	it("guards unknown /api paths before saying they are unknown", async () => {
		expect((await send(port, "/api/nope")).status).toBe(403);
		const reply = await send(port, "/api/nope", {
			headers: { "X-Shotgraft-Token": token },
		});
		expect(reply.status).toBe(404);
		expect(JSON.parse(reply.body).error.code).toBe("FILE_NOT_FOUND");
	});
});

describe("path traversal", () => {
	it.each([
		"/assets/../secret.txt",
		"/assets/%2e%2e/secret.txt",
		"/assets/..%5csecret.txt",
		"/assets/..\\secret.txt",
		"//secret.txt",
		"/secret.txt",
		"http://127.0.0.1/secret.txt",
	])("does not serve %s", async (target) => {
		const reply = await sendRaw(port, `GET ${target} HTTP/1.1`, [
			`Host: 127.0.0.1:${port}`,
		]);
		expect(reply.status).toBe(404);
		expect(reply.body).not.toContain(SECRET);
	});
});

describe("startup errors", () => {
	it("names a port that is already in use", async () => {
		const error = await startError(port, assetsDir);
		expect(error.code).toBe("STUDIO_ERROR");
		expect(error.message).toBe(
			`Port ${port} is already in use. Choose another with --port <number>.`,
		);
	});

	it.each([-1, 1.5, 65536])("rejects port %s", async (bad) => {
		expect((await startError(bad, assetsDir)).code).toBe("VALIDATION_ERROR");
	});

	it.each([
		["a missing index.html", { page: null }],
		["no token placeholder", { page: "<p></p>" }],
		[
			"two token placeholders",
			{ page: "__SHOTGRAFT_TOKEN__ __SHOTGRAFT_TOKEN__" },
		],
		["an unknown file type", { files: { "app.exe": "x" } }],
	])("refuses to start with %s", async (_label, options) => {
		const dir = makeAssetsDir(options);
		const error = await startError(0, dir);
		expect(error.code).toBe("STUDIO_ERROR");
		expect(JSON.stringify(error.details)).not.toContain("shotgraft-studio-");
		expect(error.message).not.toContain(dir);
	});

	it("refuses a subdirectory inside assets", async () => {
		const dir = makeAssetsDir();
		fs.mkdirSync(path.join(dir, "assets", "nested.js"));
		expect((await startError(0, dir)).code).toBe("STUDIO_ERROR");
	});

	it("refuses an assets directory that is a link", async () => {
		const dir = makeAssetsDir();
		const elsewhere = makeAssetsDir();
		fs.rmSync(path.join(dir, "assets"), { recursive: true });
		// "junction" needs no special rights on Windows and is ignored elsewhere.
		fs.symlinkSync(
			path.join(elsewhere, "assets"),
			path.join(dir, "assets"),
			"junction",
		);
		expect((await startError(0, dir)).code).toBe("STUDIO_ERROR");
	});

	it("refuses a linked file inside assets", async (context) => {
		const dir = makeAssetsDir();
		try {
			fs.symlinkSync(
				path.join(dir, "secret.txt"),
				path.join(dir, "assets", "linked.txt"),
				"file",
			);
		} catch (error) {
			// Windows needs Developer Mode for file links; CI on Linux always runs this.
			if ((error as NodeJS.ErrnoException).code === "EPERM") context.skip();
			throw error;
		}
		expect((await startError(0, dir)).code).toBe("STUDIO_ERROR");
	});

	it("refuses a missing assets directory", async () => {
		const dir = makeAssetsDir();
		fs.rmSync(path.join(dir, "assets"), { recursive: true });
		expect((await startError(0, dir)).code).toBe("STUDIO_ERROR");
	});
});

describe("unwanted request bodies", () => {
	it("refuses before inviting the client to send the body", async () => {
		const reply = await sendRaw(port, "POST /api/render HTTP/1.1", [
			"Host: evil.example",
			"Content-Length: 5",
			"Expect: 100-continue",
		]);
		expect(reply.status).toBe(403);
	});

	it("drops the connection once a refused body passes 105 MB", async () => {
		const chunk = Buffer.alloc(1024 * 1024);
		const sent = await new Promise<number>((resolve) => {
			const socket = net.connect(port, "127.0.0.1");
			let megabytes = 0;
			const pump = () => {
				while (megabytes < 400) {
					megabytes += 1;
					if (!socket.write(chunk)) {
						socket.once("drain", pump);
						return;
					}
				}
				socket.end();
			};
			socket.on("error", () => socket.destroy());
			socket.on("close", () => resolve(megabytes));
			socket.resume();
			socket.write(
				"POST / HTTP/1.1\r\nHost: evil.example\r\nContent-Length: 419430400\r\n\r\n",
			);
			pump();
		});
		expect(sent).toBeGreaterThan(105);
		expect(sent).toBeLessThan(150);
	});
});

describe("network and lifecycle", () => {
	it("is unreachable on any address but 127.0.0.1", async () => {
		const external = Object.values(os.networkInterfaces())
			.flatMap((entries) => entries ?? [])
			.filter((entry) => entry.family === "IPv4" && !entry.internal)
			.map((entry) => entry.address);
		const hosts = ["127.0.0.2", ...external];
		const results = await Promise.all(
			hosts.map(async (host) => [host, await canConnect(host, port)]),
		);
		expect(results).toEqual(hosts.map((host) => [host, false]));
	});

	it("closes promptly with open connections and frees the port", async () => {
		const first = await startStudioServer({ port: 0, assetsDir });
		const firstPort = portOf(first);

		const halfSent = net.connect(firstPort, "127.0.0.1");
		halfSent.on("error", () => halfSent.destroy());
		await new Promise<void>((resolve) =>
			halfSent.write("GET / HTTP/1.1\r\nHost: ", () => resolve()),
		);
		const idle = net.connect(firstPort, "127.0.0.1");
		idle.on("error", () => idle.destroy());
		await new Promise<void>((resolve) => {
			idle.once("data", () => resolve());
			idle.write(`GET / HTTP/1.1\r\nHost: 127.0.0.1:${firstPort}\r\n\r\n`);
		});

		const started = performance.now();
		const closing = first.close();
		expect(first.close()).toBe(closing);
		await closing;
		expect(performance.now() - started).toBeLessThan(1000);
		await first.close();
		halfSent.destroy();
		idle.destroy();

		expect(await canConnect("127.0.0.1", firstPort)).toBe(false);
		const again = await startStudioServer({ port: firstPort, assetsDir });
		expect(portOf(again)).toBe(firstPort);
		await again.close();
	});
});

describe("logging", () => {
	async function captureStderr(action: () => Promise<void>): Promise<string[]> {
		const lines: string[] = [];
		vi.stubEnv("SHOTGRAFT_LOG_LEVEL", "warn");
		const spy = vi
			.spyOn(process.stderr, "write")
			.mockImplementation((chunk) => {
				lines.push(String(chunk));
				return true;
			});
		try {
			await action();
		} finally {
			spy.mockRestore();
			vi.unstubAllEnvs();
		}
		return lines;
	}

	it("logs a refusal without the URL or any token", async () => {
		const supplied = "B".repeat(43);
		const lines = await captureStderr(async () => {
			await send(port, "/api/presets?private=query-value", {
				headers: { "X-Shotgraft-Token": supplied },
			});
		});
		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "")).toEqual({
			ts: expect.any(String),
			level: "warn",
			event: "studio_request_refused",
			reason: "token",
			method: "GET",
		});
		for (const hidden of ["/api/presets", "query-value", supplied, token]) {
			expect(lines[0]).not.toContain(hidden);
		}
	});

	it("answers 500 without the exception text and logs it", async () => {
		let reply: Reply | undefined;
		failure.presets = true;
		let lines: string[];
		try {
			lines = await captureStderr(async () => {
				reply = await send(port, "/api/presets", {
					headers: { "X-Shotgraft-Token": token },
				});
			});
		} finally {
			failure.presets = false;
		}
		expect(reply?.status).toBe(500);
		expect(reply?.headers).toMatchObject(COMMON_HEADERS);
		expect(JSON.parse(reply?.body ?? "")).toEqual({
			ok: false,
			error: { code: "RENDER_ERROR", message: "The Studio request failed." },
		});
		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "")).toMatchObject({
			level: "error",
			event: "studio_request_failed",
			message: "private failure detail",
		});
	});
});
