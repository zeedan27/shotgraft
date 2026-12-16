import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { logStderr } from "../contracts/envelopes.js";
import { MCP_TOOL_DEFINITIONS } from "../contracts/mcp-tools.js";
import {
	handleBeautifyReadme,
	handleComposeLayout,
	handleCreateHeroBanner,
	handleFrameScreenshot,
	handleListPresets,
	type McpHandlerContext,
	wrapMcpHandler,
} from "./handlers.js";

export interface ShotgraftMcpServerOptions {
	workspaceRoot?: string;
}

export function createShotgraftMcpServer(
	options: ShotgraftMcpServerOptions = {},
): McpServer {
	const ctx: McpHandlerContext = {
		workspaceRoot: options.workspaceRoot ?? process.cwd(),
	};

	const server = new McpServer({
		name: "shotgraft",
		version: "0.1.0",
	});

	const [frameDef, heroDef, composeDef, beautifyDef, presetsDef] =
		MCP_TOOL_DEFINITIONS;

	server.registerTool(
		frameDef.name,
		{
			description: frameDef.description,
			inputSchema: frameDef.inputSchema,
			annotations: frameDef.annotations,
		},
		wrapMcpHandler(frameDef.name, handleFrameScreenshot, ctx),
	);

	server.registerTool(
		heroDef.name,
		{
			description: heroDef.description,
			inputSchema: heroDef.inputSchema,
			annotations: heroDef.annotations,
		},
		wrapMcpHandler(heroDef.name, handleCreateHeroBanner, ctx),
	);

	server.registerTool(
		composeDef.name,
		{
			description: composeDef.description,
			inputSchema: composeDef.inputSchema,
			annotations: composeDef.annotations,
		},
		wrapMcpHandler(composeDef.name, handleComposeLayout, ctx),
	);

	server.registerTool(
		beautifyDef.name,
		{
			description: beautifyDef.description,
			inputSchema: beautifyDef.inputSchema,
			annotations: beautifyDef.annotations,
		},
		wrapMcpHandler(beautifyDef.name, handleBeautifyReadme, ctx),
	);

	server.registerTool(
		presetsDef.name,
		{
			description: presetsDef.description,
			inputSchema: presetsDef.inputSchema,
			annotations: presetsDef.annotations,
		},
		wrapMcpHandler(presetsDef.name, handleListPresets, ctx),
	);

	return server;
}

export async function startStdioMcpServer(
	options: ShotgraftMcpServerOptions = {},
): Promise<McpServer> {
	const server = createShotgraftMcpServer(options);
	const transport = new StdioServerTransport();
	await server.connect(transport);
	logStderr("info", "mcp_server_started", {
		transport: "stdio",
		workspaceRoot: options.workspaceRoot ?? process.cwd(),
	});
	return server;
}
