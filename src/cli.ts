#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Command, CommanderError } from "commander";
import {
	errorEnvelope,
	logStderr,
	okEnvelope,
	ShotgraftError,
} from "./contracts/envelopes.js";
import {
	listPresets,
	PRESET_CATEGORIES,
	type PresetCategory,
} from "./contracts/shot-spec.js";
import { startStdioMcpServer } from "./mcp/index.js";

export interface CliIo {
	stdout: (chunk: string) => void;
	stderr: (chunk: string) => void;
}

const DEFAULT_IO: CliIo = {
	stdout: (chunk) => process.stdout.write(chunk),
	stderr: (chunk) => process.stderr.write(chunk),
};

function isPresetCategory(value: string): value is PresetCategory {
	return (PRESET_CATEGORIES as readonly string[]).includes(value);
}

export function createCli(
	io: CliIo = DEFAULT_IO,
	setExitCode: (code: number) => void = () => {},
	jsonRequested = false,
): Command {
	const program = new Command();
	program
		.name("shotgraft")
		.version("0.1.0")
		.description(
			"Deterministic local mockup rendering engine, CLI, and stdio MCP server.",
		)
		.exitOverride()
		.configureOutput({
			writeOut: (str) => io.stdout(str),
			writeErr: (str) => {
				if (!jsonRequested && !str.startsWith("error:")) {
					io.stderr(str);
				}
			},
		});

	program
		.command("presets")
		.description(
			"List built-in ShotSpec canvas, frame, background, and effect presets",
		)
		.option(
			"-c, --category <category>",
			"Filter by category (all, canvas, frame, background, perspective, shadow)",
			"all",
		)
		.option("--json", "Emit machine-readable JSON envelope")
		.action((opts: { category: string; json?: boolean }) => {
			if (!isPresetCategory(opts.category)) {
				throw new ShotgraftError(
					"VALIDATION_ERROR",
					`Invalid preset category "${opts.category}". Valid categories: ${PRESET_CATEGORIES.join(", ")}`,
					{ category: opts.category },
				);
			}
			const catalog = listPresets(opts.category);
			if (opts.json) {
				io.stdout(`${JSON.stringify(okEnvelope(catalog))}\n`);
				setExitCode(0);
				return;
			}
			io.stdout(`${JSON.stringify(catalog, null, 2)}\n`);
			setExitCode(0);
		});

	program
		.command("mcp")
		.description("Start the shotgraft stdio MCP server")
		.option(
			"--workspace <dir>",
			"Workspace root directory for contained file operations",
		)
		.action(async (opts: { workspace?: string }) => {
			await startStdioMcpServer({
				workspaceRoot: opts.workspace
					? path.resolve(opts.workspace)
					: undefined,
			});
		});

	return program;
}

export async function runCli(
	argv: readonly string[],
	io: CliIo = DEFAULT_IO,
): Promise<number> {
	let exitCode = 0;
	const jsonRequested = argv.includes("--json");
	const program = createCli(
		io,
		(code) => {
			exitCode = code;
		},
		jsonRequested,
	);

	try {
		await program.parseAsync([...argv]);
		return exitCode;
	} catch (err) {
		if (err instanceof CommanderError) {
			if (
				err.code === "commander.help" ||
				err.code === "commander.helpDisplayed" ||
				err.code === "commander.version"
			) {
				return 0;
			}
			const wrapped = new ShotgraftError("VALIDATION_ERROR", err.message);
			if (jsonRequested) {
				io.stdout(`${JSON.stringify(errorEnvelope(wrapped))}\n`);
			} else {
				io.stderr(`${wrapped.message}\n`);
			}
			return wrapped.exitCode;
		}

		if (err instanceof ShotgraftError) {
			logStderr(
				"error",
				"cli_error",
				{ code: err.code, message: err.message },
				io.stderr,
			);
			if (jsonRequested) {
				io.stdout(`${JSON.stringify(errorEnvelope(err))}\n`);
			} else {
				io.stderr(`[${err.code}] ${err.message}\n`);
			}
			return err.exitCode;
		}

		const envelope = errorEnvelope(err);
		const msg = envelope.ok ? "Unexpected error" : envelope.error.message;
		logStderr("error", "cli_unexpected_error", { message: msg }, io.stderr);
		if (jsonRequested) {
			io.stdout(`${JSON.stringify(envelope)}\n`);
		} else {
			io.stderr(`[RENDER_ERROR] ${msg}\n`);
		}
		return 1;
	}
}

function isExecutedDirectly(): boolean {
	const entry = process.argv[1];
	if (!entry) return false;
	try {
		const resolved = fs.realpathSync(path.resolve(entry));
		const entryUrl = pathToFileURL(resolved).href;
		if (process.platform === "win32") {
			return import.meta.url.toLowerCase() === entryUrl.toLowerCase();
		}
		return import.meta.url === entryUrl;
	} catch {
		return false;
	}
}

if (isExecutedDirectly()) {
	const code = await runCli(process.argv);
	process.exitCode = code;
}
