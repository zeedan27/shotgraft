import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";
import { ShotgraftError } from "../src/contracts/envelopes.js";
import {
	getClientDescriptor,
	SUPPORTED_CLIENTS,
} from "../src/install/clients.js";
import { installMcpClient } from "../src/install/installer.js";

const tempHomes: string[] = [];

function makeTempHome(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shotgraft-install-"));
	tempHomes.push(dir);
	return dir;
}

afterEach(() => {
	while (tempHomes.length > 0) {
		const dir = tempHomes.pop();
		if (dir && fs.existsSync(dir)) {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	}
});

describe("8-client MCP installer (Slice 9)", () => {
	it("installs cleanly into isolated temp homes for all 8 clients and --client all", async () => {
		expect(SUPPORTED_CLIENTS).toEqual([
			"claude-code",
			"claude-desktop",
			"cursor",
			"vscode",
			"gemini-cli",
			"codex",
			"windsurf",
			"cline",
		]);

		const homeDir = makeTempHome();
		const summary = await installMcpClient({
			client: "all",
			pathEnv: { homeDir, platform: "linux" },
		});

		expect(summary.dryRun).toBe(false);
		expect(summary.serverName).toBe("shotgraft");
		expect(summary.results).toHaveLength(8);

		for (const result of summary.results) {
			expect(result.changed).toBe(true);
			expect(fs.existsSync(result.configPath)).toBe(true);
			expect(fs.existsSync(`${result.configPath}.bak`)).toBe(false);

			const desc = getClientDescriptor(result.client);
			const expectedPath = desc.resolvePath({ homeDir, platform: "linux" });
			expect(result.configPath).toBe(expectedPath);

			if (result.client === "codex") {
				const toml = fs.readFileSync(result.configPath, "utf8");
				expect(toml).toContain("[mcp_servers.shotgraft]");
				expect(toml).toContain('command = "npx"');
				expect(toml).toContain('args = ["-y", "shotgraft", "mcp"]');
			} else {
				const json = JSON.parse(
					fs.readFileSync(result.configPath, "utf8"),
				) as Record<string, Record<string, unknown>>;
				const root = json[desc.rootKey];
				expect(root).toBeDefined();
				if (result.client === "vscode") {
					expect(root?.shotgraft).toEqual({
						type: "stdio",
						command: "npx",
						args: ["-y", "shotgraft", "mcp"],
					});
				} else {
					expect(root?.shotgraft).toEqual({
						command: "npx",
						args: ["-y", "shotgraft", "mcp"],
					});
				}
			}
		}
	});

	it("preserves unrelated JSON keys/entries and creates .bak before mutating existing files", async () => {
		const homeDir = makeTempHome();
		const cursorPath = getClientDescriptor("cursor").resolvePath({
			homeDir,
			platform: "win32",
		});
		fs.mkdirSync(path.dirname(cursorPath), { recursive: true });
		const originalContent = `${JSON.stringify(
			{
				theme: "dark",
				mcpServers: {
					other: { command: "node", args: ["other.js"] },
				},
			},
			null,
			2,
		)}\n`;
		fs.writeFileSync(cursorPath, originalContent, "utf8");

		const summary = await installMcpClient({
			client: "cursor",
			pathEnv: { homeDir, platform: "win32" },
		});

		expect(summary.results[0]?.changed).toBe(true);
		expect(fs.readFileSync(`${cursorPath}.bak`, "utf8")).toBe(originalContent);

		const updated = JSON.parse(fs.readFileSync(cursorPath, "utf8")) as {
			theme: string;
			mcpServers: Record<string, unknown>;
		};
		expect(updated.theme).toBe("dark");
		expect(updated.mcpServers.other).toEqual({
			command: "node",
			args: ["other.js"],
		});
		expect(updated.mcpServers.shotgraft).toEqual({
			command: "npx",
			args: ["-y", "shotgraft", "mcp"],
		});
	});

	it("preserves Codex TOML tables, comments, blank lines, and creates config.toml.bak", async () => {
		const homeDir = makeTempHome();
		const codexPath = getClientDescriptor("codex").resolvePath({
			homeDir,
			platform: "linux",
		});
		fs.mkdirSync(path.dirname(codexPath), { recursive: true });
		const originalToml = [
			"# Codex global config",
			'model = "gpt-5"',
			"",
			"[mcp_servers.other]",
			'command = "uvx"',
			'args = ["mcp-other"]',
			"",
			"[mcp_servers.shotgraft]",
			"# Keep this comment",
			'command = "old-cmd"',
			'args = ["old"]',
			"startup_timeout_sec = 30",
			"",
			"[mcp_servers.shotgraft.env]",
			'FOO = "bar"',
			"",
		].join("\n");
		fs.writeFileSync(codexPath, originalToml, "utf8");

		const summary = await installMcpClient({
			client: "codex",
			command: "C:\\tools\\shotgraft.exe",
			pathEnv: { homeDir, platform: "linux" },
		});

		expect(summary.results[0]?.changed).toBe(true);
		expect(fs.readFileSync(`${codexPath}.bak`, "utf8")).toBe(originalToml);

		const updatedToml = fs.readFileSync(codexPath, "utf8");
		expect(updatedToml).toContain("# Codex global config");
		expect(updatedToml).toContain('model = "gpt-5"');
		expect(updatedToml).toContain("[mcp_servers.other]");
		expect(updatedToml).toContain("# Keep this comment");
		expect(updatedToml).toContain('command = "C:\\\\tools\\\\shotgraft.exe"');
		expect(updatedToml).toContain('args = ["mcp"]');
		expect(updatedToml).toContain("startup_timeout_sec = 30");
		expect(updatedToml).toContain("[mcp_servers.shotgraft.env]");
		expect(updatedToml).toContain('FOO = "bar"');
	});

	it("is idempotent on repeat identical runs for both JSON and TOML", async () => {
		const homeDir = makeTempHome();
		const first = await installMcpClient({
			client: "all",
			pathEnv: { homeDir, platform: "darwin" },
		});
		expect(first.results.every((r) => r.changed)).toBe(true);

		const second = await installMcpClient({
			client: "all",
			pathEnv: { homeDir, platform: "darwin" },
		});
		for (const result of second.results) {
			expect(result.changed).toBe(false);
			expect(fs.existsSync(`${result.configPath}.bak`)).toBe(false);
		}
	});

	it("--dry-run returns preview without touching any files or directories", async () => {
		const homeDir = makeTempHome();
		const summary = await installMcpClient({
			client: "all",
			dryRun: true,
			pathEnv: { homeDir, platform: "linux" },
		});

		expect(summary.dryRun).toBe(true);
		expect(summary.results).toHaveLength(8);
		for (const result of summary.results) {
			expect(result.changed).toBe(true);
			expect(result.dryRun).toBe(true);
			expect(result.preview).toBeDefined();
			expect(fs.existsSync(result.configPath)).toBe(false);
		}
		expect(fs.readdirSync(homeDir)).toEqual([]);
	});

	it("rejects prototype pollution, control chars, TOML injection, and malformed JSON without mutating disk", async () => {
		const homeDir = makeTempHome();

		for (const badName of [
			"__proto__",
			"constructor",
			"prototype",
			"bad\n[injected]",
			"bad\rname",
			"bad\0name",
			"-leading-dash",
		]) {
			await expect(
				installMcpClient({
					client: "codex",
					serverName: badName,
					pathEnv: { homeDir, platform: "linux" },
				}),
			).rejects.toMatchObject({
				code: "VALIDATION_ERROR",
				exitCode: 2,
			});
		}

		for (const badCmd of ["", "   ", "node\n[evil]", "node\0"]) {
			await expect(
				installMcpClient({
					client: "codex",
					command: badCmd,
					pathEnv: { homeDir, platform: "linux" },
				}),
			).rejects.toMatchObject({
				code: "VALIDATION_ERROR",
				exitCode: 2,
			});
		}

		expect(fs.readdirSync(homeDir)).toEqual([]);

		// Malformed existing JSON
		const cursorPath = getClientDescriptor("cursor").resolvePath({
			homeDir,
			platform: "linux",
		});
		fs.mkdirSync(path.dirname(cursorPath), { recursive: true });
		fs.writeFileSync(cursorPath, "{ invalid json", "utf8");

		await expect(
			installMcpClient({
				client: "cursor",
				pathEnv: { homeDir, platform: "linux" },
			}),
		).rejects.toBeInstanceOf(ShotgraftError);

		await expect(
			installMcpClient({
				client: "cursor",
				pathEnv: { homeDir, platform: "linux" },
			}),
		).rejects.toMatchObject({
			code: "INSTALL_ERROR",
			exitCode: 1,
		});
		expect(fs.readFileSync(cursorPath, "utf8")).toBe("{ invalid json");
		expect(fs.existsSync(`${cursorPath}.bak`)).toBe(false);
	});

	it("handles multi-line TOML args, [[array_of_tables]] boundaries, and fails closed on conflicts or --client all errors", async () => {
		const homeDir = makeTempHome();
		const codexPath = getClientDescriptor("codex").resolvePath({
			homeDir,
			platform: "linux",
		});
		fs.mkdirSync(path.dirname(codexPath), { recursive: true });

		// 1. Multi-line args + [[array_of_tables]] after [mcp_servers.shotgraft]
		const multilineToml = [
			"[mcp_servers.shotgraft]",
			'command = "npx"',
			"args = [",
			'  "-y",',
			'  "shotgraft",',
			'  "mcp",',
			"]",
			"",
			"[[projects]]",
			'command = "unrelated"',
			'args = ["keep-me"]',
			"",
		].join("\n");
		fs.writeFileSync(codexPath, multilineToml, "utf8");

		// Should detect idempotent match on multi-line args without corrupting
		const idempotent = await installMcpClient({
			client: "codex",
			pathEnv: { homeDir, platform: "linux" },
		});
		expect(idempotent.results[0]?.changed).toBe(false);

		// Should replace entire multi-line args span without leaving dangling lines or touching [[projects]]
		const updated = await installMcpClient({
			client: "codex",
			command: "shotgraft-bin",
			pathEnv: { homeDir, platform: "linux" },
		});
		expect(updated.results[0]?.changed).toBe(true);
		const afterUpdate = fs.readFileSync(codexPath, "utf8");
		expect(afterUpdate).toContain('command = "shotgraft-bin"');
		expect(afterUpdate).toContain('args = ["mcp"]');
		expect(afterUpdate).not.toContain('"-y",');
		expect(afterUpdate).toContain("[[projects]]");
		expect(afterUpdate).toContain('command = "unrelated"');
		expect(afterUpdate).toContain('args = ["keep-me"]');

		// 2. Conflicting inline table definition fails closed with INSTALL_ERROR
		const inlineConflict = [
			"[mcp_servers]",
			'shotgraft = { command = "npx", args = ["-y", "shotgraft", "mcp"] }',
			"",
		].join("\n");
		fs.writeFileSync(codexPath, inlineConflict, "utf8");
		await expect(
			installMcpClient({
				client: "codex",
				pathEnv: { homeDir, platform: "linux" },
			}),
		).rejects.toMatchObject({ code: "INSTALL_ERROR", exitCode: 1 });
		expect(fs.readFileSync(codexPath, "utf8")).toBe(inlineConflict);

		// 3. Non-object JSON root, non-object rootKey, directory target, and --client all fail-closed
		const failHome = makeTempHome();
		const claudeCodePath = getClientDescriptor("claude-code").resolvePath({
			homeDir: failHome,
			platform: "linux",
		});
		const cursorPath = getClientDescriptor("cursor").resolvePath({
			homeDir: failHome,
			platform: "linux",
		});
		fs.mkdirSync(path.dirname(cursorPath), { recursive: true });
		fs.writeFileSync(cursorPath, "[]", "utf8");

		await expect(
			installMcpClient({
				client: "all",
				pathEnv: { homeDir: failHome, platform: "linux" },
			}),
		).rejects.toMatchObject({ code: "INSTALL_ERROR", exitCode: 1 });
		// claude-code (earlier in SUPPORTED_CLIENTS) must NOT have been written when cursor failed
		expect(fs.existsSync(claudeCodePath)).toBe(false);

		fs.writeFileSync(cursorPath, '{"mcpServers": []}', "utf8");
		await expect(
			installMcpClient({
				client: "cursor",
				pathEnv: { homeDir: failHome, platform: "linux" },
			}),
		).rejects.toMatchObject({ code: "INSTALL_ERROR", exitCode: 1 });

		const windsurfPath = getClientDescriptor("windsurf").resolvePath({
			homeDir: failHome,
			platform: "linux",
		});
		fs.mkdirSync(windsurfPath, { recursive: true });
		await expect(
			installMcpClient({
				client: "windsurf",
				pathEnv: { homeDir: failHome, platform: "linux" },
			}),
		).rejects.toMatchObject({ code: "INSTALL_ERROR", exitCode: 1 });
	});

	it("wires shotgraft install CLI command with --json and deterministic exit codes", async () => {
		const outChunks: string[] = [];
		const errChunks: string[] = [];
		const exitCode = await runCli(
			[
				"node",
				"shotgraft",
				"install",
				"--client",
				"all",
				"--dry-run",
				"--json",
			],
			{
				stdout: (c) => outChunks.push(c),
				stderr: (c) => errChunks.push(c),
			},
		);

		expect(exitCode).toBe(0);
		const parsed = JSON.parse(outChunks.join("")) as {
			ok: boolean;
			data?: { dryRun: boolean; results: unknown[] };
		};
		expect(parsed.ok).toBe(true);
		expect(parsed.data?.dryRun).toBe(true);
		expect(parsed.data?.results).toHaveLength(8);

		const badOut: string[] = [];
		const badErr: string[] = [];
		const badClientCode = await runCli(
			["node", "shotgraft", "install", "--client", "foo", "--json"],
			{
				stdout: (c) => badOut.push(c),
				stderr: (c) => badErr.push(c),
			},
		);
		expect(badClientCode).toBe(2);
		const badParsed = JSON.parse(badOut.join("")) as {
			ok: boolean;
			error?: { code: string };
		};
		expect(badParsed.ok).toBe(false);
		expect(badParsed.error?.code).toBe("VALIDATION_ERROR");

		const protoOut: string[] = [];
		const protoErr: string[] = [];
		const protoCode = await runCli(
			[
				"node",
				"shotgraft",
				"install",
				"--client",
				"cursor",
				"--server-name",
				"__proto__",
				"--json",
			],
			{
				stdout: (c) => protoOut.push(c),
				stderr: (c) => protoErr.push(c),
			},
		);
		expect(protoCode).toBe(2);
		const protoParsed = JSON.parse(protoOut.join("")) as {
			ok: boolean;
			error?: { code: string };
		};
		expect(protoParsed.ok).toBe(false);
		expect(protoParsed.error?.code).toBe("VALIDATION_ERROR");
	});

	it("rejects quoted TOML key collisions without emitting duplicate tables", async () => {
		const homeDir = makeTempHome();
		const codexPath = getClientDescriptor("codex").resolvePath({
			homeDir,
			platform: "linux",
		});
		fs.mkdirSync(path.dirname(codexPath), { recursive: true });

		for (const conflictingToml of [
			'[mcp_servers]\n"shotgraft" = { command = "npx" }\n',
			'"mcp_servers"."shotgraft" = { command = "npx" }\n',
		]) {
			fs.writeFileSync(codexPath, conflictingToml, "utf8");
			await expect(
				installMcpClient({
					client: "codex",
					pathEnv: { homeDir, platform: "linux" },
				}),
			).rejects.toMatchObject({
				code: "INSTALL_ERROR",
				exitCode: 1,
			});
			expect(fs.readFileSync(codexPath, "utf8")).toBe(conflictingToml);
		}
	});
});
