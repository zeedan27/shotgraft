import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logStderr, ShotgraftError } from "../contracts/envelopes.js";
import { startStudioServer } from "../studio/server/server.js";

const DEFAULT_PORT = 4321;
const PORT_VARIABLE = "SHOTGRAFT_STUDIO_PORT";
const STOP_SIGNALS = ["SIGINT", "SIGTERM"] as const;

type SpawnOpener = (
	command: string,
	args: string[],
	options: { detached: boolean; stdio: "ignore" },
) => {
	on(event: "error", listener: (error: Error) => void): unknown;
	on(event: "exit", listener: (code: number | null) => void): unknown;
	unref(): void;
};

export function resolveStudioPort(
	flag: string | undefined,
	env: NodeJS.ProcessEnv,
): number {
	const source = flag === undefined ? PORT_VARIABLE : "--port";
	// An empty variable is how some shells spell "unset"; an empty flag is a mistake.
	const value = flag ?? (env[PORT_VARIABLE] || undefined);
	if (value === undefined) return DEFAULT_PORT;
	if (!/^\d{1,5}$/.test(value) || Number(value) > 65_535) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`${source} must be a whole number from 0 to 65535.`,
		);
	}
	return Number(value);
}

function openInBrowser(url: string, spawnOpener: SpawnOpener): void {
	// Only worth a warning: the URL is already printed.
	const failed = (fields: Record<string, unknown>) =>
		logStderr("warn", "studio_open_failed", fields);
	// Never through a shell, so the URL stays a plain argument. A full path on
	// Windows, which otherwise looks for the program in the current directory first.
	const [command, args] =
		process.platform === "win32"
			? [
					path.join(
						process.env.SystemRoot ?? "C:\\Windows",
						"System32",
						"rundll32.exe",
					),
					["url.dll,FileProtocolHandler", url],
				]
			: [process.platform === "darwin" ? "open" : "xdg-open", [url]];
	try {
		const child = spawnOpener(command, args, {
			detached: true,
			stdio: "ignore",
		});
		child.on("error", (error) => failed({ message: error.message }));
		child.on("exit", (code) => {
			if (code !== null && code !== 0) failed({ exitCode: code });
		});
		child.unref();
	} catch (error) {
		failed({ message: error instanceof Error ? error.message : String(error) });
	}
}

export async function executeStudioCommand(
	opts: { port?: string; open?: boolean },
	deps: {
		stdout: (chunk: string) => void;
		env?: NodeJS.ProcessEnv;
		assetsDir?: string;
		spawnOpener?: SpawnOpener;
	},
): Promise<void> {
	const port = resolveStudioPort(opts.port, deps.env ?? process.env);
	const studio = await startStudioServer({
		port,
		// Beside the compiled file, so only a built package has a page to serve.
		assetsDir:
			deps.assetsDir ?? fileURLToPath(new URL("./studio/", import.meta.url)),
	});

	// Once the terminal is gone there is nowhere left to report a failed write,
	// and Node would end the process over it.
	const ignoreWriteError = () => {};
	process.stdout.on("error", ignoreWriteError);
	process.stderr.on("error", ignoreWriteError);

	let stop = () => {};
	const stopped = new Promise<void>((resolve, reject) => {
		stop = () => {
			// No handler stays behind, so a second Ctrl+C ends the process at once.
			for (const signal of STOP_SIGNALS) process.removeListener(signal, stop);
			studio.close().then(resolve, reject);
		};
	});

	try {
		// Before the URL is printed: a stop may follow the moment it appears.
		for (const signal of STOP_SIGNALS) process.once(signal, stop);
		deps.stdout(
			`shotgraft Studio is running at ${studio.url}\nPress Ctrl+C to stop.\n`,
		);
		if (opts.open) openInBrowser(studio.url, deps.spawnOpener ?? spawn);
		await stopped;
	} finally {
		for (const signal of STOP_SIGNALS) process.removeListener(signal, stop);
		await studio.close();
		process.stdout.removeListener("error", ignoreWriteError);
		process.stderr.removeListener("error", ignoreWriteError);
	}
}
