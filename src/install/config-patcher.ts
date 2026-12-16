import { ShotgraftError } from "../contracts/envelopes.js";

export const SERVER_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export const FORBIDDEN_NAMES = new Set<string>([
	"__proto__",
	"constructor",
	"prototype",
	"tostring",
	"valueof",
]);

// biome-ignore lint/suspicious/noControlCharactersInRegex: Explicit control character security check
const CONTROL_CHAR_REGEX = /[\x00-\x1f\x7f]/;

export interface McpServerEntry {
	command: string;
	args: string[];
	type?: "stdio";
}

export interface PatchResult {
	content: string;
	changed: boolean;
}

function validateIdentifier(name: string, label: string): void {
	if (typeof name !== "string" || CONTROL_CHAR_REGEX.test(name)) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`${label} must not contain control characters.`,
		);
	}
	if (
		FORBIDDEN_NAMES.has(name) ||
		FORBIDDEN_NAMES.has(name.toLowerCase()) ||
		name === "toString" ||
		name === "valueOf"
	) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Forbidden ${label.toLowerCase()} "${name}".`,
			{ serverName: name },
		);
	}
	if (!SERVER_NAME_REGEX.test(name)) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Invalid ${label.toLowerCase()} "${name}". Must match ${SERVER_NAME_REGEX.source}.`,
			{ serverName: name },
		);
	}
}

export function validateServerName(name: string): void {
	validateIdentifier(name, "Server name");
}

export function validateCommandSpec(command: string, args: string[]): void {
	if (
		typeof command !== "string" ||
		command.trim().length === 0 ||
		command.length > 256 ||
		CONTROL_CHAR_REGEX.test(command)
	) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"Command must be a non-empty string (<= 256 chars) without control characters.",
		);
	}
	for (const arg of args) {
		if (
			typeof arg !== "string" ||
			arg.length > 1024 ||
			CONTROL_CHAR_REGEX.test(arg)
		) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				"Command arguments must be strings (<= 1024 chars) without control characters.",
			);
		}
	}
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function entriesEqual(existing: unknown, target: McpServerEntry): boolean {
	if (!isPlainObject(existing)) {
		return false;
	}
	const existingKeys = Object.keys(existing);
	const targetRecord: Record<string, unknown> = {
		...(target.type !== undefined ? { type: target.type } : {}),
		command: target.command,
		args: target.args,
	};
	const targetKeys = Object.keys(targetRecord);
	if (existingKeys.length !== targetKeys.length) {
		return false;
	}
	if (existing.command !== target.command) {
		return false;
	}
	if (existing.type !== target.type) {
		return false;
	}
	if (!Array.isArray(existing.args)) {
		return false;
	}
	if (existing.args.length !== target.args.length) {
		return false;
	}
	for (let i = 0; i < target.args.length; i++) {
		if (existing.args[i] !== target.args[i]) {
			return false;
		}
	}
	return true;
}

export function patchJsonMcpConfig(
	existingContent: string | null,
	rootKey: string,
	serverName: string,
	entry: McpServerEntry,
): PatchResult {
	validateIdentifier(rootKey, "Root key");
	validateServerName(serverName);
	validateCommandSpec(entry.command, entry.args);

	let rootObj: Record<string, unknown>;
	if (existingContent === null || existingContent.trim().length === 0) {
		rootObj = {};
	} else {
		let parsed: unknown;
		try {
			parsed = JSON.parse(existingContent);
		} catch (err) {
			throw new ShotgraftError(
				"INSTALL_ERROR",
				"Existing MCP JSON configuration is malformed and cannot be safely patched.",
				undefined,
				err,
			);
		}
		if (!isPlainObject(parsed)) {
			throw new ShotgraftError(
				"INSTALL_ERROR",
				"Existing MCP JSON configuration root must be a JSON object.",
			);
		}
		rootObj = parsed;
	}

	let serversObj: Record<string, unknown>;
	if (Object.hasOwn(rootObj, rootKey)) {
		const candidate = rootObj[rootKey];
		if (!isPlainObject(candidate)) {
			throw new ShotgraftError(
				"INSTALL_ERROR",
				`Existing "${rootKey}" property in MCP JSON config must be an object.`,
			);
		}
		serversObj = candidate;
	} else {
		serversObj = {};
		rootObj[rootKey] = serversObj;
	}

	if (
		Object.hasOwn(serversObj, serverName) &&
		entriesEqual(serversObj[serverName], entry)
	) {
		return {
			content: existingContent ?? "",
			changed: false,
		};
	}

	const nextEntry: Record<string, unknown> = {
		...(entry.type !== undefined ? { type: entry.type } : {}),
		command: entry.command,
		args: [...entry.args],
	};
	serversObj[serverName] = nextEntry;

	return {
		content: `${JSON.stringify(rootObj, null, 2)}\n`,
		changed: true,
	};
}

function escapeTomlString(value: string): string {
	return value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function formatTomlArgs(args: readonly string[]): string {
	return `[${args.map((a) => `"${escapeTomlString(a)}"`).join(", ")}]`;
}

function stripTomlComment(line: string): string {
	let inDouble = false;
	let inSingle = false;
	let escaped = false;
	for (let i = 0; i < line.length; i++) {
		const ch = line[i];
		if (escaped) {
			escaped = false;
			continue;
		}
		if (inDouble) {
			if (ch === "\\") {
				escaped = true;
			} else if (ch === '"') {
				inDouble = false;
			}
			continue;
		}
		if (inSingle) {
			if (ch === "'") {
				inSingle = false;
			}
			continue;
		}
		if (ch === '"') {
			inDouble = true;
		} else if (ch === "'") {
			inSingle = true;
		} else if (ch === "#") {
			return line.slice(0, i);
		}
	}
	return line;
}

function isTomlTableBoundary(line: string): boolean {
	const cleaned = stripTomlComment(line).trim();
	return cleaned.startsWith("[");
}

function parseTomlKeyPath(raw: string): string[] | null {
	const inner = raw.trim();
	if (inner.length === 0) {
		return null;
	}
	const segments: string[] = [];
	let current = "";
	let inDouble = false;
	let inSingle = false;
	let escaped = false;

	for (let i = 0; i < inner.length; i++) {
		const ch = inner[i];
		if (escaped) {
			current += ch;
			escaped = false;
			continue;
		}
		if (inDouble) {
			if (ch === "\\") {
				escaped = true;
			} else if (ch === '"') {
				inDouble = false;
			} else {
				current += ch;
			}
			continue;
		}
		if (inSingle) {
			if (ch === "'") {
				inSingle = false;
			} else {
				current += ch;
			}
			continue;
		}
		if (ch === '"') {
			inDouble = true;
		} else if (ch === "'") {
			inSingle = true;
		} else if (ch === ".") {
			const trimmed = current.trim();
			if (trimmed.length === 0) return null;
			segments.push(trimmed);
			current = "";
		} else {
			current += ch;
		}
	}
	const last = current.trim();
	if (last.length === 0 || inDouble || inSingle) {
		return null;
	}
	segments.push(last);
	return segments;
}

function parseTomlHeader(line: string): string[] | null {
	const cleaned = stripTomlComment(line).trim();
	if (
		cleaned.length < 3 ||
		!cleaned.startsWith("[") ||
		!cleaned.endsWith("]") ||
		cleaned.startsWith("[[")
	) {
		return null;
	}
	return parseTomlKeyPath(cleaned.slice(1, -1));
}

function parseTomlStringToken(
	raw: string,
	startIndex: number,
): { value: string; nextIndex: number } | null {
	const quote = raw[startIndex];
	if (quote !== '"' && quote !== "'") {
		return null;
	}
	let i = startIndex + 1;
	let out = "";
	while (i < raw.length) {
		const ch = raw[i];
		if (quote === '"') {
			if (ch === "\\") {
				const next = raw[i + 1];
				if (next === undefined) return null;
				if (next === "\\") out += "\\";
				else if (next === '"') out += '"';
				else if (next === "n") out += "\n";
				else if (next === "r") out += "\r";
				else if (next === "t") out += "\t";
				else out += next;
				i += 2;
				continue;
			}
			if (ch === '"') {
				return { value: out, nextIndex: i + 1 };
			}
			out += ch;
			i += 1;
		} else {
			if (ch === "'") {
				return { value: out, nextIndex: i + 1 };
			}
			out += ch;
			i += 1;
		}
	}
	return null;
}

function parseTomlStringValue(rhs: string): string | null {
	const trimmed = rhs.trim();
	const token = parseTomlStringToken(trimmed, 0);
	if (!token) return null;
	if (trimmed.slice(token.nextIndex).trim().length > 0) return null;
	return token.value;
}

function parseTomlStringArray(rhs: string): string[] | null {
	const trimmed = rhs.trim();
	if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
		return null;
	}
	let i = 1;
	const end = trimmed.length - 1;
	const items: string[] = [];
	while (i < end) {
		while (i < end && /\s/.test(trimmed[i] ?? "")) {
			i++;
		}
		if (i >= end) break;
		const token = parseTomlStringToken(trimmed, i);
		if (!token) return null;
		items.push(token.value);
		i = token.nextIndex;
		while (i < end && /\s/.test(trimmed[i] ?? "")) {
			i++;
		}
		if (i < end) {
			if (trimmed[i] !== ",") return null;
			i++;
		}
	}
	return items;
}

function hasBalancedTomlBrackets(text: string): boolean {
	let depth = 0;
	let inDouble = false;
	let inSingle = false;
	let escaped = false;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (escaped) {
			escaped = false;
			continue;
		}
		if (inDouble) {
			if (ch === "\\") escaped = true;
			else if (ch === '"') inDouble = false;
			continue;
		}
		if (inSingle) {
			if (ch === "'") inSingle = false;
			continue;
		}
		if (ch === '"') inDouble = true;
		else if (ch === "'") inSingle = true;
		else if (ch === "[") depth++;
		else if (ch === "]") {
			depth--;
			if (depth <= 0) return true;
		}
	}
	return false;
}

function hasConflictingTomlKey(
	lines: readonly string[],
	rootKey: string,
	serverName: string,
): boolean {
	let activeTable: string[] = [];
	for (const rawLine of lines) {
		if (isTomlTableBoundary(rawLine)) {
			activeTable = parseTomlHeader(rawLine) ?? ["__array_table__"];
			continue;
		}
		const cleaned = stripTomlComment(rawLine).trim();
		if (cleaned.length === 0) continue;
		const eqIdx = cleaned.indexOf("=");
		if (eqIdx <= 0) continue;
		const lhs = cleaned.slice(0, eqIdx).trim();
		const segments = parseTomlKeyPath(lhs);
		if (segments === null) continue;
		if (activeTable.length === 0) {
			if (
				segments.length >= 2 &&
				segments[0] === rootKey &&
				segments[1] === serverName
			) {
				return true;
			}
		} else if (activeTable.length === 1 && activeTable[0] === rootKey) {
			if (segments.length >= 1 && segments[0] === serverName) {
				return true;
			}
		}
	}
	return false;
}

function arraysEqual(a: readonly string[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}

export function patchTomlMcpConfig(
	existingContent: string | null,
	rootKey: string,
	serverName: string,
	entry: McpServerEntry,
): PatchResult {
	validateIdentifier(rootKey, "Root key");
	validateServerName(serverName);
	validateCommandSpec(entry.command, entry.args);

	const commandLine = `command = "${escapeTomlString(entry.command)}"`;
	const argsLine = `args = ${formatTomlArgs(entry.args)}`;

	if (existingContent === null || existingContent.trim().length === 0) {
		const block = [
			`[${rootKey}.${serverName}]`,
			commandLine,
			argsLine,
			"",
		].join("\n");
		return { content: block, changed: true };
	}

	const eol = existingContent.includes("\r\n") ? "\r\n" : "\n";
	const lines = existingContent.split(/\r?\n/);

	let sectionStart = -1;
	let sectionEnd = lines.length;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (!isTomlTableBoundary(line)) {
			continue;
		}
		if (sectionStart !== -1) {
			sectionEnd = i;
			break;
		}
		const segments = parseTomlHeader(line);
		if (
			segments !== null &&
			segments.length === 2 &&
			segments[0] === rootKey &&
			segments[1] === serverName
		) {
			sectionStart = i;
		}
	}

	if (sectionStart === -1) {
		if (hasConflictingTomlKey(lines, rootKey, serverName)) {
			throw new ShotgraftError(
				"INSTALL_ERROR",
				`Existing TOML config already defines "${rootKey}.${serverName}" using dotted keys or an inline table.`,
			);
		}
		const trimmedEnd = existingContent.replace(/(?:\r?\n)+$/, "");
		const appended = [
			trimmedEnd,
			"",
			`[${rootKey}.${serverName}]`,
			commandLine,
			argsLine,
			"",
		].join(eol);
		return { content: appended, changed: true };
	}

	let commandIdx = -1;
	let argsStartIdx = -1;
	let argsEndIdx = -1;
	let existingCommand: string | null = null;
	let existingArgs: string[] | null = null;

	for (let i = sectionStart + 1; i < sectionEnd; i++) {
		const cleaned = stripTomlComment(lines[i] ?? "").trim();
		if (cleaned.length === 0) continue;
		const eqIdx = cleaned.indexOf("=");
		if (eqIdx <= 0) continue;
		const key = cleaned.slice(0, eqIdx).trim();
		const rhs = cleaned.slice(eqIdx + 1).trim();
		if (key === "command") {
			commandIdx = i;
			existingCommand = parseTomlStringValue(rhs);
		} else if (key === "args") {
			argsStartIdx = i;
			if (rhs.startsWith("[") && !hasBalancedTomlBrackets(rhs)) {
				const collected = [rhs];
				let closedIdx = -1;
				for (let j = i + 1; j < sectionEnd; j++) {
					const part = stripTomlComment(lines[j] ?? "").trim();
					if (part.length > 0) {
						collected.push(part);
					}
					if (hasBalancedTomlBrackets(collected.join(" "))) {
						closedIdx = j;
						break;
					}
				}
				if (closedIdx === -1) {
					throw new ShotgraftError(
						"INSTALL_ERROR",
						"Existing TOML args array is unclosed and cannot be safely patched.",
					);
				}
				argsEndIdx = closedIdx;
				existingArgs = parseTomlStringArray(collected.join(" "));
				i = closedIdx;
			} else {
				argsEndIdx = i;
				existingArgs = parseTomlStringArray(rhs);
			}
		}
	}

	if (
		existingCommand === entry.command &&
		existingArgs !== null &&
		arraysEqual(existingArgs, entry.args)
	) {
		return { content: existingContent, changed: false };
	}

	const nextLines = [...lines];
	if (commandIdx !== -1) {
		nextLines[commandIdx] = commandLine;
	}
	if (argsStartIdx !== -1) {
		const span = argsEndIdx - argsStartIdx + 1;
		nextLines.splice(argsStartIdx, span, argsLine);
	}

	// Insert missing keys right after the section header (or after commandLine)
	if (commandIdx === -1 && argsStartIdx === -1) {
		nextLines.splice(sectionStart + 1, 0, commandLine, argsLine);
	} else if (commandIdx === -1) {
		nextLines.splice(sectionStart + 1, 0, commandLine);
	} else if (argsStartIdx === -1) {
		const insertAt = commandIdx + 1;
		nextLines.splice(insertAt, 0, argsLine);
	}

	return {
		content: nextLines.join(eol),
		changed: true,
	};
}
