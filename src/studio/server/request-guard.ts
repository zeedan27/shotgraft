import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { STUDIO_HEADERS, STUDIO_ROUTES } from "../contract.js";

export type GuardRefusal = "host" | "origin" | "token";

export function createSessionToken(): string {
	return randomBytes(32).toString("base64url");
}

// rawHeaders, because Node silently keeps only the first of two Host headers.
function singleHost(rawHeaders: string[]): string | null {
	const values = rawHeaders.filter(
		(_, i) => i % 2 === 1 && rawHeaders[i - 1]?.toLowerCase() === "host",
	);
	return values.length === 1 ? (values[0] ?? null) : null;
}

function tokenMatches(supplied: unknown, expected: string): boolean {
	if (typeof supplied !== "string") return false;
	const a = Buffer.from(supplied);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function checkRequest(
	request: Pick<IncomingMessage, "method" | "url" | "headers" | "rawHeaders">,
	session: { port: number; token: string },
): GuardRefusal | null {
	const names = ["127.0.0.1", "localhost"];
	const allowed = names.map((name) => `${name}:${session.port}`);
	// Browsers leave the default port out of Host.
	if (session.port === 80) allowed.push(...names);

	const host = singleHost(request.rawHeaders);
	if (host === null || !allowed.includes(host)) return "host";

	const { origin } = request.headers;
	if (origin === undefined) {
		if (request.method !== "GET") return "origin";
	} else if (origin !== `http://${host}`) {
		return "origin";
	}

	const path = (request.url ?? "").split("?", 1)[0] ?? "";
	if (
		path.startsWith(STUDIO_ROUTES.apiPrefix) &&
		!tokenMatches(
			request.headers[STUDIO_HEADERS.token.toLowerCase()],
			session.token,
		)
	) {
		return "token";
	}
	return null;
}
