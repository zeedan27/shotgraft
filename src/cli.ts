#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Command, CommanderError } from "commander";
import type { HeroCommandOptions } from "./cli/hero-command.js";
import type { RenderCommandOptions } from "./cli/render-command.js";
import {
	errorEnvelope,
	logStderr,
	okEnvelope,
	ShotgraftError,
} from "./contracts/envelopes.js";
import type { PresetCategory } from "./contracts/shot-spec.js";
import { SUPPORTED_CLIENTS } from "./install/clients.js";

export interface CliIo {
	stdout: (chunk: string) => void;
	stderr: (chunk: string) => void;
}

const DEFAULT_IO: CliIo = {
	stdout: (chunk) => process.stdout.write(chunk),
	stderr: (chunk) => process.stderr.write(chunk),
};

function isPresetCategory(
	value: string,
	categories: readonly string[],
): value is PresetCategory {
	return categories.includes(value);
}

export function createCli(
	io: CliIo = DEFAULT_IO,
	setExitCode: (code: number) => void = () => {},
	jsonRequested = false,
	workspaceRoot: string = process.cwd(),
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
		.command("render")
		.description(
			"Render one to four screenshots or replay a .shotspec.json sidecar",
		)
		.argument(
			"<inputOrSpec...>",
			"Workspace-relative input PNG/JPEG/WebP path(s) or .shotspec.json sidecar",
		)
		.option("--out <path>", "Workspace-relative output PNG file path")
		.option("--frame <style>", "Device or window frame preset")
		.option("--bg <preset>", "Background gradient or texture preset")
		.option("--canvas <preset>", "Target canvas preset")
		.option("--perspective <preset>", "Optional 3D perspective preset")
		.option("--layout <kind>", "Multi-screenshot layout preset")
		.option("--theme <theme>", "Surface color theme (dark or light)")
		.option("--padding <px>", "Outer canvas padding in pixels (0..320)")
		.option("--title <text>", "Window, tab, or header title")
		.option("--url <text>", "Display-only URL shown in browser frames")
		.option(
			"--dark-light",
			"Generate matched dark and light PNGs plus GitHub <picture> Markdown",
		)
		.option("--sidecar", "Write a matching .shotspec.json sidecar")
		.option("--json", "Emit machine-readable JSON envelope")
		.action(async (inputs: string[], opts: RenderCommandOptions) => {
			const { executeRenderCommand } = await import("./cli/render-command.js");
			const result = await executeRenderCommand(inputs, opts, workspaceRoot);
			if (opts.json) {
				io.stdout(`${JSON.stringify(okEnvelope(result))}\n`);
			} else {
				const summary = result.darkPath
					? `${result.darkPath} + ${result.lightPath}`
					: result.outputPath;
				io.stdout(
					`Rendered ${summary} (${result.width}x${result.height}, ${result.durationMs} ms)\n`,
				);
				if (result.pictureMarkdown) {
					io.stdout(`${result.pictureMarkdown}\n`);
				}
			}
			setExitCode(0);
		});

	program
		.command("hero")
		.description("Generate a wide GitHub README hero banner PNG")
		.requiredOption("--title <text>", "Primary hero headline")
		.option("--subtitle <text>", "Optional supporting tagline")
		.option("--badge <text>", "Optional pill badge above the headline")
		.option("--icon <path>", "Workspace-relative SVG or PNG icon path")
		.option("--out <path>", "Workspace-relative output PNG file path")
		.option("--bg <preset>", "Background gradient or texture preset")
		.option(
			"--canvas <preset>",
			"Canvas preset (readme-hero, og-card, or social-x)",
		)
		.option("--theme <theme>", "Surface color theme (dark or light)")
		.option("--sidecar", "Write a matching .shotspec.json sidecar")
		.option("--json", "Emit machine-readable JSON envelope")
		.action(async (opts: HeroCommandOptions) => {
			const { executeHeroCommand } = await import("./cli/hero-command.js");
			const result = await executeHeroCommand(opts, workspaceRoot);
			if (opts.json) {
				io.stdout(`${JSON.stringify(okEnvelope(result))}\n`);
			} else {
				io.stdout(
					`Rendered ${result.outputPath} (${result.width}x${result.height}, ${result.durationMs} ms)\n`,
				);
			}
			setExitCode(0);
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
		.action(async (opts: { category: string; json?: boolean }) => {
			const { listPresets, PRESET_CATEGORIES } = await import(
				"./contracts/shot-spec.js"
			);
			if (!isPresetCategory(opts.category, PRESET_CATEGORIES)) {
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
			const { startStdioMcpServer } = await import("./mcp/index.js");
			await startStdioMcpServer({
				workspaceRoot: opts.workspace
					? path.resolve(opts.workspace)
					: undefined,
			});
		});

	program
		.command("studio")
		.description("Start the local visual Studio on this computer")
		.option("--port <n>", "Port to listen on (default: 4321)")
		.option("--open", "Open the Studio in your default browser")
		.action(async (opts: { port?: string; open?: boolean }) => {
			const { executeStudioCommand } = await import("./cli/studio-command.js");
			await executeStudioCommand(opts, { stdout: io.stdout });
			setExitCode(0);
		});

	program
		.command("install")
		.description("Register shotgraft MCP server in local AI client configs")
		.requiredOption(
			"--client <client>",
			`Target MCP client (${SUPPORTED_CLIENTS.join(", ")}, or all)`,
		)
		.option("--server-name <name>", "MCP server key name (default: shotgraft)")
		.option("--command <cmd>", "Executable command (default: npx)")
		.option("--dry-run", "Preview config changes without writing files")
		.option("--json", "Emit machine-readable JSON envelope")
		.action(
			async (opts: {
				client: string;
				serverName?: string;
				command?: string;
				dryRun?: boolean;
				json?: boolean;
			}) => {
				const { installMcpClient } = await import("./install/installer.js");
				const summary = await installMcpClient({
					client: opts.client,
					serverName: opts.serverName,
					command: opts.command,
					dryRun: opts.dryRun,
				});
				if (opts.json) {
					io.stdout(`${JSON.stringify(okEnvelope(summary))}\n`);
				} else {
					for (const item of summary.results) {
						const status = item.dryRun
							? item.changed
								? "would update"
								: "unchanged (dry-run)"
							: item.changed
								? "updated"
								: "unchanged";
						io.stdout(`${item.client}: ${status} (${item.configPath})\n`);
					}
				}
				setExitCode(0);
			},
		);

	return program;
}

export async function runCli(
	argv: readonly string[],
	io: CliIo = DEFAULT_IO,
	workspaceRoot: string = process.cwd(),
): Promise<number> {
	let exitCode = 0;
	const jsonRequested = argv.includes("--json");
	const program = createCli(
		io,
		(code) => {
			exitCode = code;
		},
		jsonRequested,
		workspaceRoot,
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
