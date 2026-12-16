import fs from "node:fs";
import { ShotgraftError } from "../contracts/envelopes.js";
import { writeFileAtomic } from "../security/atomic-fs.js";
import {
	type ClientPathEnv,
	getClientDescriptor,
	isSupportedClient,
	SUPPORTED_CLIENTS,
	type SupportedClient,
} from "./clients.js";
import {
	type McpServerEntry,
	patchJsonMcpConfig,
	patchTomlMcpConfig,
	validateCommandSpec,
	validateServerName,
} from "./config-patcher.js";

export interface InstallClientOptions {
	client: string;
	serverName?: string;
	command?: string;
	args?: string[];
	dryRun?: boolean;
	pathEnv?: ClientPathEnv;
}

export interface InstallClientResult {
	client: SupportedClient;
	configPath: string;
	changed: boolean;
	backupPath?: string;
	dryRun: boolean;
	preview?: string;
}

export interface InstallSummary {
	serverName: string;
	command: string;
	args: string[];
	dryRun: boolean;
	results: InstallClientResult[];
}

interface PlannedInstallWrite {
	client: SupportedClient;
	configPath: string;
	changed: boolean;
	existingContent: string | null;
	nextContent: string;
}

function readExistingConfigIfPresent(configPath: string): string | null {
	if (!fs.existsSync(configPath)) {
		return null;
	}
	try {
		const stat = fs.statSync(configPath);
		if (!stat.isFile()) {
			throw new ShotgraftError(
				"INSTALL_ERROR",
				`Target config path "${configPath}" exists and is not a regular file.`,
				{ configPath },
			);
		}
		return fs.readFileSync(configPath, "utf8");
	} catch (err) {
		if (err instanceof ShotgraftError) {
			throw err;
		}
		throw new ShotgraftError(
			"INSTALL_ERROR",
			`Unable to read existing config "${configPath}".`,
			{ configPath },
			err,
		);
	}
}

function writeAtomicInstallFile(
	targetPath: string,
	content: string,
	label: string,
): void {
	try {
		writeFileAtomic(targetPath, content);
	} catch (err) {
		throw new ShotgraftError(
			"INSTALL_ERROR",
			`Failed to write ${label} "${targetPath}".`,
			{ configPath: targetPath },
			err,
		);
	}
}

export async function installMcpClient(
	options: InstallClientOptions,
): Promise<InstallSummary> {
	const serverName = options.serverName ?? "shotgraft";
	validateServerName(serverName);

	const command = options.command ?? "npx";
	const args =
		options.args ??
		(options.command === undefined ? ["-y", "shotgraft", "mcp"] : ["mcp"]);
	validateCommandSpec(command, args);

	let targets: SupportedClient[];
	if (options.client === "all") {
		targets = [...SUPPORTED_CLIENTS];
	} else if (isSupportedClient(options.client)) {
		targets = [options.client];
	} else {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Unsupported MCP client "${options.client}". Supported clients: ${SUPPORTED_CLIENTS.join(", ")}, all`,
			{ client: options.client },
		);
	}

	const dryRun = options.dryRun ?? false;

	// Pass 1: read and patch all targets in memory before any disk writes (fail-closed)
	const planned: PlannedInstallWrite[] = [];
	for (const client of targets) {
		const descriptor = getClientDescriptor(client);
		const configPath = descriptor.resolvePath(options.pathEnv);
		const existingContent = readExistingConfigIfPresent(configPath);

		const entry: McpServerEntry = {
			...(descriptor.includeTypeStdio ? { type: "stdio" } : {}),
			command,
			args: [...args],
		};

		const patched =
			descriptor.format === "toml"
				? patchTomlMcpConfig(
						existingContent,
						descriptor.rootKey,
						serverName,
						entry,
					)
				: patchJsonMcpConfig(
						existingContent,
						descriptor.rootKey,
						serverName,
						entry,
					);

		planned.push({
			client,
			configPath,
			changed: patched.changed,
			existingContent,
			nextContent: patched.content,
		});
	}

	// Pass 2: emit dry-run previews or perform atomic .bak + config writes
	const results: InstallClientResult[] = [];
	for (const item of planned) {
		if (!item.changed) {
			results.push({
				client: item.client,
				configPath: item.configPath,
				changed: false,
				dryRun,
			});
			continue;
		}

		if (dryRun) {
			results.push({
				client: item.client,
				configPath: item.configPath,
				changed: true,
				dryRun: true,
				preview: item.nextContent,
			});
			continue;
		}

		let backupPath: string | undefined;
		if (item.existingContent !== null) {
			backupPath = `${item.configPath}.bak`;
			writeAtomicInstallFile(backupPath, item.existingContent, "config backup");
		}
		writeAtomicInstallFile(item.configPath, item.nextContent, "config");

		results.push({
			client: item.client,
			configPath: item.configPath,
			changed: true,
			...(backupPath !== undefined ? { backupPath } : {}),
			dryRun: false,
		});
	}

	return {
		serverName,
		command,
		args: [...args],
		dryRun,
		results,
	};
}
