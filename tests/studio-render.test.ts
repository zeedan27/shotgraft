import diagnostics from "node:diagnostics_channel";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import v8 from "node:v8";
import vm from "node:vm";
import { Worker } from "node:worker_threads";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	composeMockup,
	type RenderMockupResult,
	renderHeroBanner,
	renderMockup,
} from "../src/renderer/pipeline.js";
import { createRenderQueue } from "../src/studio/server/render-queue.js";
import { startStudioServer } from "../src/studio/server/server.js";

const failure = vi.hoisted(() => ({ render: null as Error | null }));
// `after` runs once, when the next single-slot render has its pixels but has not
// returned them, so a test can hold that render or block the thread in it.
const control = vi.hoisted(() => ({
	calls: 0,
	after: null as (() => Promise<void>) | null,
}));
vi.mock("../src/renderer/pipeline.js", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("../src/renderer/pipeline.js")>();
	return {
		...original,
		renderMockup: async (...args: Parameters<typeof original.renderMockup>) => {
			control.calls += 1;
			const { after } = control;
			control.after = null;
			if (failure.render) throw failure.render;
			const result = await original.renderMockup(...args);
			await after?.();
			return result;
		},
	};
});

const MB = 1024 * 1024;
const MAX_BODY = 105 * MB;
const MAX_IMAGE = 25 * MB;
const SMALL = {
	canvas: { preset: "custom", width: 640, height: 400 },
} as const;

type Slot = { kind: string; [key: string]: unknown };

interface Upload {
	body: Buffer;
	contentType: string;
}

interface Reply {
	status: number;
	headers: http.IncomingHttpHeaders;
	body: Buffer;
}

let studio: Awaited<ReturnType<typeof startStudioServer>>;
let assetsDir: string;
let port: number;
let token: string;
let red: Buffer;
let green: Buffer;
let blue: Buffer;
let yellow: Buffer;

function solid(background: string): Promise<Buffer> {
	return sharp({
		create: { width: 160, height: 100, channels: 3, background },
	})
		.png()
		.toBuffer();
}

async function encode(form: FormData): Promise<Upload> {
	const response = new Response(form);
	return {
		body: Buffer.from(await response.arrayBuffer()),
		contentType: response.headers.get("content-type") ?? "",
	};
}

function formOf(spec: unknown, slots: Slot[], images: Buffer[] = []): FormData {
	const form = new FormData();
	form.append("spec", JSON.stringify(spec));
	form.append("slots", JSON.stringify(slots));
	for (const image of images) {
		form.append("image", new Blob([new Uint8Array(image)]), "shot.png");
	}
	return form;
}

function upload(
	spec: unknown,
	slots: Slot[],
	images: Buffer[] = [],
): Promise<Upload> {
	return encode(formOf(spec, slots, images));
}

const agents: http.Agent[] = [];

// Keep-alive, as browsers do: after "Connection: close" Node drops the socket
// with the answer, and an early 413 is lost while the body is still being sent.
function newAgent(): http.Agent {
	const agent = new http.Agent({ keepAlive: true });
	agents.push(agent);
	return agent;
}

function open(
	headers: Record<string, string>,
	options: { token?: boolean } = {},
) {
	const request = http.request({
		host: "127.0.0.1",
		port,
		path: "/api/render",
		method: "POST",
		headers: {
			Origin: `http://127.0.0.1:${port}`,
			...(options.token === false ? {} : { "X-Shotgraft-Token": token }),
			...headers,
		},
		agent: newAgent(),
	});
	const reply = new Promise<Reply>((resolve, reject) => {
		request.on("response", (response) => {
			const chunks: Buffer[] = [];
			response.on("data", (chunk: Buffer) => chunks.push(chunk));
			response.on("error", reject);
			response.on("end", () =>
				resolve({
					status: response.statusCode ?? 0,
					headers: response.headers,
					body: Buffer.concat(chunks),
				}),
			);
		});
		request.on("error", reject);
	});
	return { request, reply };
}

function post(
	{ body, contentType }: Upload,
	options: { chunked?: boolean; token?: boolean } = {},
): Promise<Reply> {
	const { request, reply } = open(
		{
			"Content-Type": contentType,
			...(options.chunked
				? { "Transfer-Encoding": "chunked" }
				: { "Content-Length": String(body.length) }),
		},
		options,
	);
	request.end(body);
	return reply;
}

// The server says "continue" only after admitting, so it proves admission.
function hold({ body, contentType }: Upload) {
	const { request, reply } = open({
		"Content-Type": contentType,
		"Content-Length": String(body.length),
		Expect: "100-continue",
	});
	const state = { continued: false };
	const admitted = new Promise<boolean>((resolve) => {
		request.on("continue", () => {
			state.continued = true;
			resolve(true);
		});
		reply.then(
			() => resolve(false),
			() => resolve(false),
		);
	});
	return { request, reply, state, admitted, finish: () => request.end(body) };
}

// The server may not have seen a disconnect yet, so ask until it has. Bounded,
// so a place that is never freed fails the test.
async function holdOnceFree(body: Upload) {
	for (let attempt = 0; attempt < 500; attempt++) {
		const next = hold(body);
		if (await next.admitted) return next;
		next.request.destroy();
	}
	throw new Error("the place was never freed");
}

// The server's own view of the next request it receives.
function nextExchange() {
	return new Promise<{ uploaded: Promise<unknown>; closed: Promise<unknown> }>(
		(resolve) => {
			const channel = "http.server.request.start";
			const listen = (message: unknown) => {
				diagnostics.unsubscribe(channel, listen);
				const { request, response } = message as {
					request: http.IncomingMessage;
					response: http.ServerResponse;
				};
				// Subscribed here, before anything can be emitted.
				resolve({
					uploaded: new Promise((done) => request.once("end", done)),
					closed: once(response, "close"),
				});
			};
			diagnostics.subscribe(channel, listen);
		},
	);
}

// Holds the next render until released.
function gateRender() {
	const entered = deferred();
	const release = deferred();
	control.after = () => {
		entered.resolve();
		return release.promise;
	};
	return { entered: entered.promise, release };
}

async function turns(count = 10): Promise<void> {
	for (let i = 0; i < count; i++) {
		await new Promise((resolve) => setImmediate(resolve));
	}
}

function errorOf(reply: Reply): { code: string; message: string } {
	return JSON.parse(reply.body.toString("utf8")).error;
}

async function pixels(png: Buffer) {
	const { data, info } = await sharp(png)
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height };
}

async function captureStderr(action: () => Promise<void>): Promise<string[]> {
	const lines: string[] = [];
	const spy = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
		lines.push(String(chunk));
		return true;
	});
	try {
		await action();
	} finally {
		spy.mockRestore();
	}
	return lines;
}

beforeAll(async () => {
	assetsDir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-render-"));
	fs.writeFileSync(
		path.join(assetsDir, "index.html"),
		'<meta name="shotgraft-token" content="__SHOTGRAFT_TOKEN__">',
	);
	fs.mkdirSync(path.join(assetsDir, "assets"));
	studio = await startStudioServer({ port: 0, assetsDir });
	port = Number(new URL(studio.url).port);
	// Not fetch: it refuses some ports, and the system may pick one of them.
	const page = await new Promise<string>((resolve, reject) => {
		http
			.get(studio.url, { agent: false }, (response) => {
				let text = "";
				response.setEncoding("utf8");
				response.on("data", (chunk: string) => {
					text += chunk;
				});
				response.on("end", () => resolve(text));
			})
			.on("error", reject);
	});
	token = /content="([^"]*)"/.exec(page)?.[1] ?? "";
	[red, green, blue, yellow] = await Promise.all([
		solid("#ff0000"),
		solid("#00ff00"),
		solid("#0000ff"),
		solid("#ffff00"),
	]);
});

afterAll(async () => {
	for (const agent of agents) agent.destroy();
	await studio?.close();
	fs.rmSync(assetsDir, { recursive: true, force: true });
});

interface ParityCase {
	name: string;
	spec: Record<string, unknown>;
	slots: () => Slot[];
	images: () => Buffer[];
	library: () => Promise<RenderMockupResult>;
	size: [string, string];
}

const TEXT = "\u001b[32mok\u001b[0m done";
const LIGHT = { ...SMALL, theme: "light", frame: { style: "macos-light" } };
const TILT = { ...SMALL, perspective: { preset: "tilt-left" } };
const HERO = { typography: { title: "Hero" } };

const PARITY: ParityCase[] = [
	{
		name: "no slots as a hero banner",
		spec: HERO,
		slots: () => [],
		images: () => [],
		library: () => renderHeroBanner(HERO),
		size: ["1600", "500"],
	},
	{
		name: "one captioned image without its caption",
		spec: SMALL,
		slots: () => [{ kind: "image", caption: "not drawn" }],
		images: () => [red],
		library: () => renderMockup(red, SMALL),
		size: ["640", "400"],
	},
	{
		name: "two images in order",
		spec: SMALL,
		slots: () => [
			{ kind: "image", caption: "first" },
			{ kind: "image", caption: "second" },
		],
		images: () => [red, green],
		library: () =>
			composeMockup(
				[
					{ imageBuffer: red, caption: "first" },
					{ imageBuffer: green, caption: "second" },
				],
				SMALL,
			),
		size: ["640", "400"],
	},
	{
		name: "four images in order",
		spec: { ...SMALL, layout: { kind: "bento-grid" } },
		slots: () => [1, 2, 3, 4].map(() => ({ kind: "image" })),
		images: () => [red, green, blue, yellow],
		library: () =>
			composeMockup(
				[red, green, blue, yellow].map((imageBuffer) => ({ imageBuffer })),
				{ ...SMALL, layout: { kind: "bento-grid", gap: 32, columns: 2 } },
			),
		size: ["640", "400"],
	},
	{
		name: "terminal text",
		spec: SMALL,
		slots: () => [{ kind: "ansi-text", text: TEXT }],
		images: () => [],
		library: () => renderMockup({ ansiText: TEXT }, SMALL),
		size: ["640", "400"],
	},
	{
		name: "mixed image and text",
		spec: SMALL,
		slots: () => [{ kind: "ansi-text", text: TEXT }, { kind: "image" }],
		images: () => [blue],
		library: () =>
			composeMockup([{ ansiText: TEXT }, { imageBuffer: blue }], SMALL),
		size: ["640", "400"],
	},
	{
		name: "a tilted frame at double density",
		spec: { ...TILT, canvas: { ...TILT.canvas, pixelRatio: 2 } },
		slots: () => [{ kind: "image" }],
		images: () => [green],
		library: () =>
			renderMockup(green, {
				perspective: { preset: "tilt-left" },
				canvas: { ...SMALL.canvas, pixelRatio: 2 },
			}),
		size: ["1280", "800"],
	},
	{
		name: "the light theme",
		spec: LIGHT,
		slots: () => [{ kind: "image" }],
		images: () => [yellow],
		library: () =>
			renderMockup(yellow, {
				...SMALL,
				theme: "light",
				frame: { style: "macos-light" },
			}),
		size: ["640", "400"],
	},
];

describe("rendering", () => {
	it.each(PARITY)("matches the library for $name", async (row) => {
		const reply = await post(await upload(row.spec, row.slots(), row.images()));
		expect(reply.status).toBe(200);
		expect(reply.headers["content-type"]).toBe("image/png");
		expect(reply.headers["content-length"]).toBe(String(reply.body.length));
		expect(reply.headers["cache-control"]).toBe("no-store");
		expect([
			reply.headers["x-shotgraft-width"],
			reply.headers["x-shotgraft-height"],
		]).toEqual(row.size);
		expect(reply.headers["x-shotgraft-duration-ms"]).toMatch(/^\d+(\.\d+)?$/);

		const actual = await pixels(reply.body);
		const expected = await pixels((await row.library()).pngBuffer);
		expect([String(actual.width), String(actual.height)]).toEqual(row.size);
		expect(actual.data.equals(expected.data)).toBe(true);
	});

	it("reads a multipart body written the way WebKit writes it", async () => {
		const boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW";
		const field = (disposition: string, value: Buffer | string) => [
			`--${boundary}\r\nContent-Disposition: form-data; ${disposition}\r\n\r\n`,
			value,
			"\r\n",
		];
		const parts = [
			...field('name="spec"', JSON.stringify(SMALL)),
			...field('name="slots"', '[{"kind":"image"}]'),
			...field(
				'name="image"; filename="Screen Shot.png"\r\nContent-Type: image/png',
				red,
			),
			`--${boundary}--\r\n`,
		];
		const reply = await post({
			body: Buffer.concat(parts.map((part) => Buffer.from(part))),
			contentType: `multipart/form-data; boundary=${boundary}`,
		});
		expect(reply.status).toBe(200);
		const expected = await pixels((await renderMockup(red, SMALL)).pngBuffer);
		expect((await pixels(reply.body)).data.equals(expected.data)).toBe(true);
	});

	it("drops inputs and typography.iconPath before validating", async () => {
		const reply = await post(
			await upload(
				{ ...SMALL, inputs: [], typography: { title: "T", iconPath: "" } },
				[{ kind: "image" }],
				[red],
			),
		);
		expect(reply.status).toBe(200);
	});

	it("writes no files", async () => {
		const temp = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-nowrite-"));
		for (const name of ["TMPDIR", "TMP", "TEMP"]) vi.stubEnv(name, temp);
		const spies = [
			vi.spyOn(fs, "writeFile"),
			vi.spyOn(fs, "writeFileSync"),
			vi.spyOn(fs, "appendFileSync"),
			vi.spyOn(fs, "createWriteStream"),
			vi.spyOn(fs, "mkdirSync"),
			vi.spyOn(fs.promises, "writeFile"),
			vi.spyOn(fs.promises, "mkdir"),
		];
		try {
			const reply = await post(await upload(SMALL, [{ kind: "image" }], [red]));
			expect(reply.status).toBe(200);
			for (const spy of spies) expect(spy).not.toHaveBeenCalled();
			expect(fs.readdirSync(temp)).toEqual([]);
			expect(fs.readdirSync(assetsDir).sort()).toEqual([
				"assets",
				"index.html",
			]);
		} finally {
			for (const spy of spies) spy.mockRestore();
			vi.unstubAllEnvs();
			fs.rmSync(temp, { recursive: true, force: true });
		}
	});
});

function changed(change: (form: FormData) => void): () => Promise<Upload> {
	return () => {
		const form = formOf(SMALL, [{ kind: "image" }], [red]);
		change(form);
		return encode(form);
	};
}

const file = (text: string) => new Blob([text]);

const MALFORMED: [string, () => Promise<Upload>, number, string][] = [
	[
		"a urlencoded body",
		async () => ({
			body: Buffer.from("spec=%7B%7D&slots=%5B%5D"),
			contentType: "application/x-www-form-urlencoded",
		}),
		400,
		"VALIDATION_ERROR",
	],
	[
		"a JSON body",
		async () => ({
			body: Buffer.from("{}"),
			contentType: "application/json",
		}),
		400,
		"VALIDATION_ERROR",
	],
	[
		"a truncated body",
		async () => {
			const whole = await upload(SMALL, [{ kind: "image" }], [red]);
			return { ...whole, body: whole.body.subarray(0, -60) };
		},
		400,
		"VALIDATION_ERROR",
	],
	["no spec", changed((f) => f.delete("spec")), 400, "VALIDATION_ERROR"],
	["no slots", changed((f) => f.delete("slots")), 400, "VALIDATION_ERROR"],
	[
		"two specs",
		changed((f) => f.append("spec", "{}")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"two slot lists",
		changed((f) => f.append("slots", "[]")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"an unknown field",
		changed((f) => f.append("path", "/etc/passwd")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"spec as a file",
		changed((f) => f.set("spec", file("{}"), "spec.json")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"slots as a file",
		changed((f) => f.set("slots", file('[{"kind":"image"}]'), "s.json")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"image as text",
		changed((f) => f.set("image", "/etc/passwd")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"spec that is not JSON",
		changed((f) => f.set("spec", "{")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"spec that is an array",
		changed((f) => f.set("spec", "[]")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"spec that is null",
		changed((f) => f.set("spec", "null")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"spec with non-object typography",
		changed((f) => f.set("spec", '{"typography":"x"}')),
		400,
		"VALIDATION_ERROR",
	],
	[
		"slots that are not JSON",
		changed((f) => f.set("slots", "[")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"five slots",
		() =>
			upload(
				SMALL,
				[1, 2, 3, 4, 5].map(() => ({ kind: "image" })),
				[red, red, red, red, red],
			),
		400,
		"VALIDATION_ERROR",
	],
	[
		"fewer images than image slots",
		changed((f) => f.delete("image")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"more images than image slots",
		changed((f) => f.append("image", file("x"), "x.png")),
		400,
		"VALIDATION_ERROR",
	],
	[
		"a slot with a path",
		() => upload(SMALL, [{ kind: "image", path: "a.png" }], [red]),
		400,
		"VALIDATION_ERROR",
	],
	[
		"an image that cannot be decoded",
		() => upload(SMALL, [{ kind: "image" }], [Buffer.from("not an image")]),
		400,
		"UNSUPPORTED_FORMAT",
	],
	[
		"a canvas that is too large",
		() =>
			upload(
				{
					canvas: {
						preset: "custom",
						width: 4096,
						height: 4096,
						pixelRatio: 2,
					},
				},
				[],
			),
		413,
		"PIXEL_LIMIT_EXCEEDED",
	],
];

describe("refused requests", () => {
	it.each(MALFORMED)("refuses %s", async (_name, build, status, code) => {
		const reply = await post(await build());
		expect([reply.status, errorOf(reply).code]).toEqual([status, code]);
	});

	it("names the slot field that is wrong", async () => {
		const reply = await post(
			await upload(SMALL, [{ kind: "image", path: "a.png" }], [red]),
		);
		expect(errorOf(reply).message).toBe('slots.0: Unrecognized key: "path"');
	});

	it("refuses a missing token", async () => {
		const reply = await post(await upload(SMALL, []), { token: false });
		expect([reply.status, errorOf(reply).code]).toEqual([403, "STUDIO_ERROR"]);
	});
});

describe("images that fail after their header", () => {
	it.each([
		["alone", 0],
		["beside a good one", 1],
	])("refuses a truncated image %s and keeps serving", async (_name, good) => {
		const size = { width: 800, height: 600, channels: 3 as const };
		const noise = Buffer.alloc(800 * 600 * 3);
		for (let i = 0, seed = 1; i < noise.length; i++) {
			seed = (seed * 48271) % 2147483647;
			noise[i] = seed & 0xff;
		}
		const png = await sharp(noise, { raw: size }).png().toBuffer();
		const images = [...(good ? [red] : []), png.subarray(0, png.length / 2)];
		const reply = await post(
			await upload(
				SMALL,
				images.map(() => ({ kind: "image" })),
				images,
			),
		);
		expect([reply.status, errorOf(reply).code]).toEqual([
			400,
			"UNSUPPORTED_FORMAT",
		]);
		const next = await post(await upload(SMALL, [{ kind: "image" }], [red]));
		expect(next.status).toBe(200);
	});
});

describe("size limits", () => {
	it("accepts an image of exactly 25 MB and refuses one byte more", async () => {
		const padded = Buffer.alloc(MAX_IMAGE + 1);
		red.copy(padded);
		const exact = await post(
			await upload(SMALL, [{ kind: "image" }], [padded.subarray(0, MAX_IMAGE)]),
		);
		expect(exact.status).toBe(200);
		const over = await post(await upload(SMALL, [{ kind: "image" }], [padded]));
		expect([over.status, errorOf(over).code]).toEqual([
			413,
			"PIXEL_LIMIT_EXCEEDED",
		]);
	}, 30_000);

	it("allows a body of exactly 105 MB and refuses one byte more", async () => {
		const junk = Buffer.alloc(MAX_BODY + 1);
		// A browser-length boundary: the parser rejects very short ones outright,
		// which would answer 400 without looking at the body.
		const contentType =
			"multipart/form-data; boundary=----WebKitFormBoundary7MA4YWxkTrZu0gW";
		const exact = await post({
			body: junk.subarray(0, MAX_BODY),
			contentType,
		});
		expect([exact.status, errorOf(exact)]).toEqual([
			400,
			{
				code: "VALIDATION_ERROR",
				message: "The form data could not be read.",
			},
		]);
		for (const chunked of [false, true]) {
			const over = await post({ body: junk, contentType }, { chunked });
			expect([chunked, over.status, errorOf(over).code]).toEqual([
				chunked,
				413,
				"PIXEL_LIMIT_EXCEEDED",
			]);
		}
	}, 30_000);

	it("does not invite a body that declares itself too large", async () => {
		const { request, reply } = open({
			"Content-Type": "multipart/form-data; boundary=x",
			"Content-Length": String(MAX_BODY + 1),
			Expect: "100-continue",
		});
		let continued = false;
		request.on("continue", () => {
			continued = true;
		});
		expect((await reply).status).toBe(413);
		expect(continued).toBe(false);
		request.destroy();
	});
});

describe("queue over HTTP", () => {
	it("admits two requests and refuses the third before its body", async () => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		const first = hold(body);
		expect(await first.admitted).toBe(true);
		const second = hold(body);
		expect(await second.admitted).toBe(true);

		const third = hold(body);
		const refused = await third.reply;
		expect([refused.status, errorOf(refused).code]).toEqual([
			429,
			"STUDIO_ERROR",
		]);
		expect(refused.headers["retry-after"]).toBe("1");
		expect(third.state.continued).toBe(false);
		third.request.destroy();

		first.finish();
		second.finish();
		expect((await first.reply).status).toBe(200);
		expect((await second.reply).status).toBe(200);
		expect((await post(body)).status).toBe(200);
	});

	it("frees the place of a client that leaves mid-upload, silently", async () => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		const lines = await captureStderr(async () => {
			const leaver = hold(body);
			const stayer = hold(body);
			expect(await leaver.admitted).toBe(true);
			expect(await stayer.admitted).toBe(true);
			leaver.request.write(body.body.subarray(0, 100));
			leaver.request.destroy();

			const next = await holdOnceFree(body);
			next.finish();
			stayer.finish();
			expect((await next.reply).status).toBe(200);
			expect((await stayer.reply).status).toBe(200);
		});
		// Neither a client that left nor a full queue is logged.
		expect(lines).toEqual([]);
	});
});

describe("engine failures", () => {
	it.each([
		["an unexpected error", new Error("private failure detail")],
		[
			"an engine render error",
			new ShotgraftError("RENDER_ERROR", "private failure detail"),
		],
	])("answers %s with a general 500 and logs it", async (_name, error) => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		let reply: Reply | undefined;
		failure.render = error;
		let lines: string[];
		try {
			lines = await captureStderr(async () => {
				reply = await post(body);
			});
		} finally {
			failure.render = null;
		}
		expect(reply?.status).toBe(500);
		expect(JSON.parse(reply?.body.toString("utf8") ?? "")).toEqual({
			ok: false,
			error: { code: "RENDER_ERROR", message: "The Studio request failed." },
		});
		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "")).toMatchObject({
			level: "error",
			event: "studio_request_failed",
			message: "private failure detail",
		});
		expect((await post(body)).status).toBe(200);
	});
});

describe("clients that leave", () => {
	it("frees the place of a client that leaves after uploading, and never renders for it", async () => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		control.calls = 0;
		const gate = gateRender();
		const lines = await captureStderr(async () => {
			const first = post(body);
			try {
				await gate.entered;
				const exchange = nextExchange();
				const leaver = open({
					"Content-Type": body.contentType,
					"Content-Length": String(body.body.length),
				});
				leaver.reply.catch(() => undefined);
				leaver.request.end(body.body);
				await (await exchange).uploaded;
				await turns();
				leaver.request.destroy();

				const next = await holdOnceFree(body);
				next.finish();
				gate.release.resolve();
				expect((await next.reply).status).toBe(200);
				expect((await first).status).toBe(200);
			} finally {
				gate.release.resolve();
			}
		});
		expect(control.calls).toBe(2);
		expect(lines).toEqual([]);
	});

	it("keeps the place of a client that leaves mid-render, and logs nothing", async () => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		const gate = gateRender();
		const lines = await captureStderr(async () => {
			const exchange = nextExchange();
			const leaver = open({
				"Content-Type": body.contentType,
				"Content-Length": String(body.body.length),
			});
			leaver.reply.catch(() => undefined);
			leaver.request.end(body.body);
			const { closed } = await exchange;
			try {
				await gate.entered;
				leaver.request.destroy();
				await closed;

				const waiting = hold(body);
				expect(await waiting.admitted).toBe(true);
				const refused = hold(body);
				expect((await refused.reply).status).toBe(429);
				refused.request.destroy();

				waiting.finish();
				// A failure nobody is waiting for must not be logged either.
				gate.release.reject(new Error("late failure"));
				expect((await waiting.reply).status).toBe(200);
			} finally {
				gate.release.resolve();
			}
		});
		expect(lines).toEqual([]);
	});

	it("notices a disconnect that happened while a render blocked the process", async () => {
		const body = await upload(SMALL, [{ kind: "image" }], [red]);
		const closed = new Int32Array(new SharedArrayBuffer(4));
		// Another thread owns the waiting client, so it can leave while this one
		// is blocked.
		const client = new Worker(
			`const net = require("node:net");
			const { parentPort, workerData } = require("node:worker_threads");
			let socket;
			parentPort.on("message", ({ port, data }) => {
				if (port) {
					socket = net.connect(port, "127.0.0.1", () => socket.write(data));
					return;
				}
				socket.once("close", () => {
					Atomics.store(workerData, 0, 1);
					Atomics.notify(workerData, 0);
				});
				socket.destroy();
			});`,
			{ eval: true, workerData: closed },
		);
		const head = [
			"POST /api/render HTTP/1.1",
			`Host: 127.0.0.1:${port}`,
			`Origin: http://127.0.0.1:${port}`,
			`X-Shotgraft-Token: ${token}`,
			`Content-Type: ${body.contentType}`,
			`Content-Length: ${body.body.length}`,
		];
		control.calls = 0;
		const gate = gateRender();
		let timedOut = false;
		const hold = control.after as unknown as () => Promise<void>;
		control.after = async () => {
			await hold();
			// Blocking from a poll-phase callback is the worst case: the next
			// loop turn still runs before the disconnect can be read.
			await new Promise((resolve) => fs.stat(".", resolve));
			client.postMessage({});
			timedOut = Atomics.wait(closed, 0, 0, 5000) === "timed-out";
		};
		try {
			const lines = await captureStderr(async () => {
				const first = post(body);
				await gate.entered;
				const exchange = nextExchange();
				client.postMessage({
					port,
					data: Buffer.concat([
						Buffer.from(`${head.join("\r\n")}\r\n\r\n`),
						body.body,
					]),
				});
				await (await exchange).uploaded;
				await turns();
				gate.release.resolve();
				expect((await first).status).toBe(200);
				// Queued behind the leaver, so its turn has passed once this ends.
				expect((await post(body)).status).toBe(200);
			});
			expect(timedOut).toBe(false);
			expect(control.calls).toBe(2);
			expect(lines).toEqual([]);
		} finally {
			gate.release.resolve();
			await client.terminate();
		}
	});
});

// A promise the test settles by hand.
function deferred() {
	let resolve!: () => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<void>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

function admitted<T>(value: T | null): T {
	if (value === null) throw new Error("expected to be admitted");
	return value;
}

describe("render queue", () => {
	it("admits two and frees a place when the work settles", async () => {
		const queue = createRenderQueue();
		const a = deferred();
		const b = deferred();
		const first = admitted(queue.admit(() => a.promise));
		const second = admitted(queue.admit(() => b.promise));
		expect(queue.admit(async () => {})).toBeNull();

		a.resolve();
		await first;
		const third = admitted(
			queue.admit(() => {
				throw new Error("sync");
			}),
		);
		await expect(third).rejects.toThrow("sync");
		b.reject(new Error("async"));
		await expect(second).rejects.toThrow("async");
		admitted(queue.admit(async () => {}));
		admitted(queue.admit(async () => {}));
	});

	it("runs tasks one at a time in call order, even after a failure", async () => {
		const queue = createRenderQueue();
		const { signal } = new AbortController();
		const gate = deferred();
		const order: string[] = [];
		const first = admitted(
			queue.admit((inTurn) =>
				inTurn(async () => {
					order.push("first starts");
					await gate.promise;
				}, signal),
			),
		);
		const second = admitted(
			queue.admit((inTurn) =>
				inTurn(async () => {
					order.push("second starts");
					return "done";
				}, signal),
			),
		);
		await turns();
		expect(order).toEqual(["first starts"]);
		gate.reject(new Error("boom"));
		await expect(first).rejects.toThrow("boom");
		expect(await second).toBe("done");
		expect(order).toEqual(["first starts", "second starts"]);
	});

	it("drops a task aborted while waiting, without overtaking", async () => {
		const queue = createRenderQueue();
		const live = new AbortController().signal;
		const leaver = new AbortController();
		const gate = deferred();
		const order: string[] = [];
		const first = admitted(
			queue.admit((inTurn) => inTurn(() => gate.promise, live)),
		);
		const second = admitted(
			queue.admit((inTurn) =>
				inTurn(async () => {
					order.push("second");
				}, leaver.signal),
			),
		);
		const reason = new Error("left");
		leaver.abort(reason);
		await expect(second).rejects.toBe(reason);

		const third = admitted(
			queue.admit((inTurn) =>
				inTurn(async () => {
					order.push("third");
				}, live),
			),
		);
		await turns();
		expect(order).toEqual([]);
		gate.resolve();
		await Promise.all([first, third]);
		expect(order).toEqual(["third"]);
	});

	it("never starts a task whose signal was already aborted", async () => {
		const queue = createRenderQueue();
		const task = vi.fn(async () => {});
		const reason = new Error("gone");
		const work = admitted(
			queue.admit((inTurn) => inTurn(task, AbortSignal.abort(reason))),
		);
		await expect(work).rejects.toBe(reason);
		await turns();
		expect(task).not.toHaveBeenCalled();
	});

	it("releases what aborted waiting tasks held while another still runs", async () => {
		v8.setFlagsFromString("--expose-gc");
		const collect = vm.runInNewContext("gc") as () => void;
		const queue = createRenderQueue();
		const gate = deferred();
		const running = admitted(
			queue.admit((inTurn) =>
				inTurn(() => gate.promise, new AbortController().signal),
			),
		);
		// A function of its own, so nothing here keeps the buffer reachable.
		const leave = async () => {
			const upload = Buffer.alloc(8 * MB);
			const client = new AbortController();
			const work = admitted(
				queue.admit((inTurn) =>
					inTurn(async () => upload.length, client.signal),
				),
			);
			client.abort();
			await expect(work).rejects.toThrow();
			return new WeakRef(upload);
		};
		const uploads = [await leave(), await leave(), await leave()];

		await turns();
		collect();
		expect(uploads.map((ref) => ref.deref())).toEqual([
			undefined,
			undefined,
			undefined,
		]);
		gate.resolve();
		await running;
	});

	it("keeps the place of a task aborted while running until it ends", async () => {
		const queue = createRenderQueue();
		const client = new AbortController();
		const gate = deferred();
		let settled = false;
		const running = admitted(
			queue.admit((inTurn) => inTurn(() => gate.promise, client.signal)),
		).then(() => {
			settled = true;
		});
		const other = deferred();
		const waiting = admitted(queue.admit(() => other.promise));
		await turns();

		client.abort();
		await turns();
		expect(settled).toBe(false);
		expect(queue.admit(async () => {})).toBeNull();

		gate.resolve();
		await running;
		await admitted(queue.admit(async () => {}));
		other.resolve();
		await waiting;
	});
});
