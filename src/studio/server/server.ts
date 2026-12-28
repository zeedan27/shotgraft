import http from "node:http";
import {
	errorEnvelope,
	logStderr,
	okEnvelope,
	ShotgraftError,
	type ShotgraftErrorCode,
} from "../../contracts/envelopes.js";
import { listPresets } from "../../contracts/shot-spec.js";
import { STUDIO_LIMITS, STUDIO_ROUTES } from "../contract.js";
import { checkRequest, createSessionToken } from "./request-guard.js";
import { loadStudioAssets, type StudioAsset } from "./static-assets.js";

const LOOPBACK = "127.0.0.1";

const COMMON_HEADERS: Record<string, string> = {
	"Cache-Control": "no-store",
	"X-Content-Type-Options": "nosniff",
	"Referrer-Policy": "no-referrer",
	"Content-Security-Policy":
		"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

// Closing at once would hide the answer from the browser, so discard a bounded amount first.
function discardBody(request: http.IncomingMessage): void {
	let received = 0;
	request.on("data", (chunk: Buffer) => {
		received += chunk.length;
		if (received > STUDIO_LIMITS.maxBodyBytes) request.destroy();
	});
}

function send(
	response: http.ServerResponse,
	status: number,
	contentType: string,
	body: Buffer,
): void {
	// Only once answering: a route that wants the body must be able to read it first.
	discardBody(response.req);
	response.writeHead(status, {
		"Content-Type": contentType,
		"Content-Length": body.length,
	});
	response.end(body);
}

function sendJson(
	response: http.ServerResponse,
	status: number,
	envelope: unknown,
): void {
	send(
		response,
		status,
		"application/json; charset=utf-8",
		Buffer.from(JSON.stringify(envelope)),
	);
}

function sendError(
	response: http.ServerResponse,
	status: number,
	code: ShotgraftErrorCode,
	message: string,
): void {
	sendJson(response, status, errorEnvelope(new ShotgraftError(code, message)));
}

function createHandler(
	session: { port: number; token: string },
	files: ReadonlyMap<string, StudioAsset>,
): http.RequestListener {
	return (request, response) => {
		try {
			for (const [name, value] of Object.entries(COMMON_HEADERS)) {
				response.setHeader(name, value);
			}

			const refusal = checkRequest(request, session);
			if (refusal !== null) {
				logStderr("warn", "studio_request_refused", {
					reason: refusal,
					method: request.method,
				});
				sendError(
					response,
					403,
					"STUDIO_ERROR",
					"This request did not come from the open Studio page. Reload the page and try again.",
				);
				return;
			}

			// Matched as sent: no decoding or normalising, and nothing reaches the disk.
			const route = (request.url ?? "").split("?", 1)[0] ?? "";
			const file = files.get(route);
			if (file === undefined && route !== STUDIO_ROUTES.presets) {
				sendError(response, 404, "FILE_NOT_FOUND", "There is nothing here.");
				return;
			}
			if (request.method !== "GET") {
				response.setHeader("Allow", "GET");
				sendError(
					response,
					405,
					"VALIDATION_ERROR",
					"This route only accepts GET.",
				);
				return;
			}
			if (file === undefined) {
				sendJson(response, 200, okEnvelope(listPresets()));
				return;
			}
			send(response, 200, file.contentType, file.body);
		} catch (error) {
			logStderr("error", "studio_request_failed", {
				message: error instanceof Error ? error.message : String(error),
			});
			sendError(response, 500, "RENDER_ERROR", "The Studio request failed.");
		}
	};
}

function listen(server: http.Server, port: number): Promise<number> {
	return new Promise((resolve, reject) => {
		const fail = (error: NodeJS.ErrnoException) => {
			reject(
				new ShotgraftError(
					"STUDIO_ERROR",
					error.code === "EADDRINUSE"
						? `Port ${port} is already in use. Choose another with --port <number>.`
						: `The Studio could not listen on port ${port}. Choose another with --port <number>.`,
					{ port },
					error,
				),
			);
		};
		server.once("error", fail);
		server.listen(port, LOOPBACK, () => {
			server.off("error", fail);
			server.on("error", (error) => {
				logStderr("error", "studio_server_error", { message: error.message });
			});
			const address = server.address();
			resolve(
				address !== null && typeof address === "object" ? address.port : port,
			);
		});
	});
}

export async function startStudioServer(options: {
	port: number;
	assetsDir: string;
}): Promise<{ url: string; close: () => Promise<void> }> {
	const { port, assetsDir } = options;
	if (!Number.isInteger(port) || port < 0 || port > 65_535) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"The port must be a whole number from 0 to 65535.",
		);
	}

	const token = createSessionToken();
	const { page, assets } = loadStudioAssets(assetsDir, token);
	const files = new Map(assets).set(STUDIO_ROUTES.page, {
		body: page,
		contentType: "text/html; charset=utf-8",
	});

	// The port is filled in once known; port 0 lets the system choose it.
	const session = { port, token };
	// Node would answer a missing Host with a bare 400; checkRequest answers it.
	const handler = createHandler(session, files);
	const server = http.createServer({ requireHostHeader: false }, handler);
	// Without this, Node invites the client to send the body before any check runs.
	server.on("checkContinue", handler);
	session.port = await listen(server, port);

	let closed: Promise<void> | undefined;
	return {
		url: `http://${LOOPBACK}:${session.port}`,
		close: () => {
			closed ??= new Promise((resolve, reject) => {
				server.close((error) => (error ? reject(error) : resolve()));
				server.closeAllConnections();
			});
			return closed;
		},
	};
}
