import { lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { ShotgraftError } from "../../contracts/envelopes.js";
import { STUDIO_ROUTES, STUDIO_TOKEN_PLACEHOLDER } from "../contract.js";

export interface StudioAsset {
	body: Buffer;
	contentType: string;
}

const CONTENT_TYPES: ReadonlyMap<string, string> = new Map([
	[".js", "text/javascript; charset=utf-8"],
	[".css", "text/css; charset=utf-8"],
	[".svg", "image/svg+xml"],
	[".png", "image/png"],
	[".woff", "font/woff"],
	[".woff2", "font/woff2"],
	[".txt", "text/plain; charset=utf-8"],
]);

// Messages and details name files only, never absolute paths.
function startupError(
	message: string,
	file: string,
	cause?: unknown,
): ShotgraftError {
	return new ShotgraftError(
		"STUDIO_ERROR",
		`${message} Rebuild or reinstall shotgraft.`,
		{ file },
		cause,
	);
}

function readRegularFile(filePath: string, name: string): Buffer {
	try {
		// lstat, so a symlink is refused and not followed.
		if (lstatSync(filePath).isFile()) return readFileSync(filePath);
	} catch (error) {
		throw startupError(`Studio file "${name}" could not be read.`, name, error);
	}
	throw startupError(`Studio file "${name}" is not a regular file.`, name);
}

function listAssetNames(directory: string): string[] {
	try {
		// lstat here too: readdir would follow a linked directory.
		if (lstatSync(directory).isDirectory()) return readdirSync(directory);
	} catch (error) {
		throw startupError(
			'Studio directory "assets" could not be read.',
			"assets",
			error,
		);
	}
	throw startupError('Studio path "assets" is not a directory.', "assets");
}

export function loadStudioAssets(
	assetsDir: string,
	token: string,
): { page: Buffer; assets: ReadonlyMap<string, StudioAsset> } {
	const parts = readRegularFile(
		path.join(assetsDir, "index.html"),
		"index.html",
	)
		.toString("utf8")
		.split(STUDIO_TOKEN_PLACEHOLDER);
	if (parts.length !== 2) {
		throw startupError(
			`Studio file "index.html" must contain the token placeholder exactly once, found ${parts.length - 1}.`,
			"index.html",
		);
	}

	const directory = path.join(assetsDir, "assets");
	const assets = new Map<string, StudioAsset>();
	for (const name of listAssetNames(directory)) {
		const contentType = CONTENT_TYPES.get(path.extname(name));
		if (contentType === undefined) {
			throw startupError(`Studio file "${name}" has an unknown type.`, name);
		}
		assets.set(`${STUDIO_ROUTES.assetsPrefix}${name}`, {
			body: readRegularFile(path.join(directory, name), name),
			contentType,
		});
	}

	return { page: Buffer.from(parts.join(token)), assets };
}
