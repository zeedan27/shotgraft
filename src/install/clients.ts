import os from "node:os";
import path from "node:path";

export const SUPPORTED_CLIENTS = [
	"claude-code",
	"claude-desktop",
	"cursor",
	"vscode",
	"gemini-cli",
	"codex",
	"windsurf",
	"cline",
] as const;

export type SupportedClient = (typeof SUPPORTED_CLIENTS)[number];

export type ConfigFormat = "json" | "toml";

export interface ClientPathEnv {
	homeDir?: string;
	platform?: NodeJS.Platform;
	appDataDir?: string;
	xdgConfigHome?: string;
}

export interface ClientDescriptor {
	id: SupportedClient;
	label: string;
	format: ConfigFormat;
	rootKey: string;
	includeTypeStdio?: boolean;
	resolvePath: (env?: ClientPathEnv) => string;
}

function resolveBaseEnv(env?: ClientPathEnv): {
	homeDir: string;
	platform: NodeJS.Platform;
	appDataDir: string;
	xdgConfigHome: string;
} {
	const hasExplicitHome = env?.homeDir !== undefined;
	const homeDir = env?.homeDir ?? os.homedir();
	const platform = env?.platform ?? process.platform;
	const pathImpl = platform === "win32" ? path.win32 : path.posix;

	const appDataDir =
		env?.appDataDir ??
		(hasExplicitHome
			? pathImpl.join(homeDir, "AppData", "Roaming")
			: (process.env.APPDATA ?? pathImpl.join(homeDir, "AppData", "Roaming")));

	const xdgConfigHome =
		env?.xdgConfigHome ??
		(hasExplicitHome
			? pathImpl.join(homeDir, ".config")
			: (process.env.XDG_CONFIG_HOME ?? pathImpl.join(homeDir, ".config")));

	return { homeDir, platform, appDataDir, xdgConfigHome };
}

function joinPlatformPath(
	platform: NodeJS.Platform,
	base: string,
	...segments: string[]
): string {
	return platform === "win32"
		? path.win32.join(base, ...segments)
		: path.posix.join(base, ...segments);
}

export const CLIENT_DESCRIPTORS: Record<SupportedClient, ClientDescriptor> = {
	"claude-code": {
		id: "claude-code",
		label: "Claude Code",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform } = resolveBaseEnv(env);
			return joinPlatformPath(platform, homeDir, ".claude.json");
		},
	},
	"claude-desktop": {
		id: "claude-desktop",
		label: "Claude Desktop",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform, appDataDir, xdgConfigHome } =
				resolveBaseEnv(env);
			if (platform === "darwin") {
				return joinPlatformPath(
					platform,
					homeDir,
					"Library",
					"Application Support",
					"Claude",
					"claude_desktop_config.json",
				);
			}
			if (platform === "win32") {
				return joinPlatformPath(
					platform,
					appDataDir,
					"Claude",
					"claude_desktop_config.json",
				);
			}
			return joinPlatformPath(
				platform,
				xdgConfigHome,
				"Claude",
				"claude_desktop_config.json",
			);
		},
	},
	cursor: {
		id: "cursor",
		label: "Cursor",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform } = resolveBaseEnv(env);
			return joinPlatformPath(platform, homeDir, ".cursor", "mcp.json");
		},
	},
	vscode: {
		id: "vscode",
		label: "VS Code",
		format: "json",
		rootKey: "servers",
		includeTypeStdio: true,
		resolvePath: (env) => {
			const { homeDir, platform, appDataDir, xdgConfigHome } =
				resolveBaseEnv(env);
			if (platform === "darwin") {
				return joinPlatformPath(
					platform,
					homeDir,
					"Library",
					"Application Support",
					"Code",
					"User",
					"mcp.json",
				);
			}
			if (platform === "win32") {
				return joinPlatformPath(
					platform,
					appDataDir,
					"Code",
					"User",
					"mcp.json",
				);
			}
			return joinPlatformPath(
				platform,
				xdgConfigHome,
				"Code",
				"User",
				"mcp.json",
			);
		},
	},
	"gemini-cli": {
		id: "gemini-cli",
		label: "Gemini CLI",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform } = resolveBaseEnv(env);
			return joinPlatformPath(platform, homeDir, ".gemini", "settings.json");
		},
	},
	codex: {
		id: "codex",
		label: "Codex CLI",
		format: "toml",
		rootKey: "mcp_servers",
		resolvePath: (env) => {
			const { homeDir, platform } = resolveBaseEnv(env);
			return joinPlatformPath(platform, homeDir, ".codex", "config.toml");
		},
	},
	windsurf: {
		id: "windsurf",
		label: "Windsurf",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform } = resolveBaseEnv(env);
			return joinPlatformPath(
				platform,
				homeDir,
				".codeium",
				"windsurf",
				"mcp_config.json",
			);
		},
	},
	cline: {
		id: "cline",
		label: "Cline",
		format: "json",
		rootKey: "mcpServers",
		resolvePath: (env) => {
			const { homeDir, platform, appDataDir, xdgConfigHome } =
				resolveBaseEnv(env);
			const subpath = [
				"Code",
				"User",
				"globalStorage",
				"saoudrizwan.claude-dev",
				"settings",
				"cline_mcp_settings.json",
			];
			if (platform === "darwin") {
				return joinPlatformPath(
					platform,
					homeDir,
					"Library",
					"Application Support",
					...subpath,
				);
			}
			if (platform === "win32") {
				return joinPlatformPath(platform, appDataDir, ...subpath);
			}
			return joinPlatformPath(platform, xdgConfigHome, ...subpath);
		},
	},
};

export function isSupportedClient(value: string): value is SupportedClient {
	return (SUPPORTED_CLIENTS as readonly string[]).includes(value);
}

export function getClientDescriptor(client: SupportedClient): ClientDescriptor {
	return CLIENT_DESCRIPTORS[client];
}
