import os from "node:os";

export type ShotgraftErrorCode =
	| "VALIDATION_ERROR"
	| "UNSUPPORTED_FORMAT"
	| "PATH_CONTAINMENT_ERROR"
	| "EXTERNAL_RESOURCE_BLOCKED"
	| "PIXEL_LIMIT_EXCEEDED"
	| "FILE_NOT_FOUND"
	| "RENDER_ERROR"
	| "INSTALL_ERROR"
	| "STUDIO_ERROR";

export const ERROR_EXIT_CODES: Record<ShotgraftErrorCode, number> = {
	VALIDATION_ERROR: 2,
	UNSUPPORTED_FORMAT: 2,
	PATH_CONTAINMENT_ERROR: 3,
	EXTERNAL_RESOURCE_BLOCKED: 3,
	PIXEL_LIMIT_EXCEEDED: 3,
	FILE_NOT_FOUND: 1,
	RENDER_ERROR: 1,
	INSTALL_ERROR: 1,
	STUDIO_ERROR: 1,
};

export class ShotgraftError extends Error {
	readonly code: ShotgraftErrorCode;
	readonly exitCode: number;
	readonly details?: Record<string, unknown>;

	constructor(
		code: ShotgraftErrorCode,
		message: string,
		details?: Record<string, unknown>,
		cause?: unknown,
	) {
		super(message, cause !== undefined ? { cause } : undefined);
		this.name = "ShotgraftError";
		this.code = code;
		this.exitCode = ERROR_EXIT_CODES[code];
		if (details !== undefined) {
			this.details = details;
		}
	}
}

export type CliJsonEnvelope<T> =
	| { ok: true; data: T }
	| {
			ok: false;
			error: {
				code: ShotgraftErrorCode;
				message: string;
				details?: Record<string, unknown>;
			};
	  };

export function okEnvelope<T>(data: T): CliJsonEnvelope<T> {
	return { ok: true, data };
}

export function errorEnvelope(err: unknown): CliJsonEnvelope<never> {
	if (err instanceof ShotgraftError) {
		return {
			ok: false,
			error: {
				code: err.code,
				message: redactSensitiveText(err.message),
				...(err.details !== undefined
					? {
							details: redactFieldValue(err.details) as Record<string, unknown>,
						}
					: {}),
			},
		};
	}

	const message =
		err instanceof Error ? err.message : "An unexpected error occurred";
	return {
		ok: false,
		error: {
			code: "RENDER_ERROR",
			message: redactSensitiveText(message),
		},
	};
}

export type LogLevel = "error" | "warn" | "info" | "debug";

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
	error: 0,
	warn: 1,
	info: 2,
	debug: 3,
};

function getConfiguredLogLevel(): LogLevel {
	const raw = (process.env.SHOTGRAFT_LOG_LEVEL ?? "warn").toLowerCase();
	if (raw === "error" || raw === "warn" || raw === "info" || raw === "debug") {
		return raw;
	}
	return "warn";
}

const SECRET_TOKEN_PATTERNS: readonly RegExp[] = [
	/\bsk-[A-Za-z0-9_-]{10,}\b/g,
	/\bghp_[A-Za-z0-9_]{10,}\b/g,
	/\bgho_[A-Za-z0-9_]{10,}\b/g,
	/\bBearer\s+[A-Za-z0-9._-]{8,}\b/gi,
];

export function redactSensitiveText(text: string): string {
	let result = text;
	for (const pattern of SECRET_TOKEN_PATTERNS) {
		result = result.replace(pattern, "[REDACTED]");
	}
	result = result.replace(
		/([?&](?:token|api_?key|secret|password|access_token)=)([^&\s"']+)/gi,
		"$1[REDACTED]",
	);

	const home = os.homedir();
	if (home && home.length > 1) {
		const escapedHome = home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		result = result.replace(new RegExp(escapedHome, "gi"), "~");
		const slashHome = home.replaceAll("\\", "/");
		if (slashHome !== home) {
			const escapedSlashHome = slashHome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
			result = result.replace(new RegExp(escapedSlashHome, "gi"), "~");
		}
	}
	return result;
}

function redactFieldValue(value: unknown): unknown {
	if (typeof value === "string") {
		return redactSensitiveText(value);
	}
	if (value instanceof Error) {
		return {
			name: value.name,
			message: redactSensitiveText(value.message),
		};
	}
	if (Array.isArray(value)) {
		return value.map((item) => redactFieldValue(item));
	}
	if (value !== null && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(value)) {
			out[k] = redactFieldValue(v);
		}
		return out;
	}
	return value;
}

export function logStderr(
	level: LogLevel,
	event: string,
	fields?: Record<string, unknown>,
	sink: (chunk: string) => void = (chunk) => {
		process.stderr.write(chunk);
	},
): void {
	const threshold = LOG_LEVEL_PRIORITY[getConfiguredLogLevel()];
	if (LOG_LEVEL_PRIORITY[level] > threshold) {
		return;
	}

	const redactedFields =
		fields !== undefined
			? (redactFieldValue(fields) as Record<string, unknown>)
			: {};

	const entry = {
		...redactedFields,
		ts: new Date().toISOString(),
		level,
		event: redactSensitiveText(event),
	};
	sink(`${JSON.stringify(entry)}\n`);
}
