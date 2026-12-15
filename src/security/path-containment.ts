import fs from "node:fs";
import path from "node:path";
import { ShotgraftError } from "../contracts/envelopes.js";
import { assertNoExternalResources } from "./input-guard.js";

export interface ResolveContainedPathOptions {
	allowRoot?: boolean;
}

const WINDOWS_RESERVED_BASENAME = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: intentional security check for ASCII control chars
const CONTROL_CHAR_PATTERN = /[\x00-\x1f]/;

function isInsideRoot(
	canonicalRoot: string,
	canonicalCandidate: string,
	allowRoot: boolean,
): boolean {
	const rel = path.relative(canonicalRoot, canonicalCandidate);
	if (rel === "") {
		return allowRoot;
	}
	if (
		rel === ".." ||
		rel.startsWith(`..${path.sep}`) ||
		rel.startsWith("../") ||
		path.isAbsolute(rel)
	) {
		return false;
	}
	return true;
}

function resolveWithDeepestExistingAncestor(targetAbs: string): string {
	const missingSegments: string[] = [];
	let current = targetAbs;

	while (true) {
		try {
			const stat = fs.lstatSync(current);
			if (stat.isSymbolicLink()) {
				try {
					const realAncestor = fs.realpathSync(current);
					return missingSegments.length === 0
						? realAncestor
						: path.join(realAncestor, ...missingSegments);
				} catch (err) {
					throw new ShotgraftError(
						"PATH_CONTAINMENT_ERROR",
						`Dangling symlink is not permitted in path: "${targetAbs}"`,
						undefined,
						err,
					);
				}
			}
			const realAncestor = fs.realpathSync(current);
			return missingSegments.length === 0
				? realAncestor
				: path.join(realAncestor, ...missingSegments);
		} catch (err) {
			if (err instanceof ShotgraftError) {
				throw err;
			}
			const parent = path.dirname(current);
			if (parent === current) {
				break;
			}
			missingSegments.unshift(path.basename(current));
			current = parent;
		}
	}

	const realAncestor = fs.realpathSync(current);
	return missingSegments.length === 0
		? realAncestor
		: path.join(realAncestor, ...missingSegments);
}

export function resolveContainedPath(
	workspaceRoot: string,
	targetPath: string,
	options: ResolveContainedPathOptions = {},
): string {
	const allowRoot = options.allowRoot ?? false;

	if (typeof targetPath !== "string" || targetPath.trim().length === 0) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			"Path must be a non-empty workspace-relative string",
		);
	}

	if (CONTROL_CHAR_PATTERN.test(targetPath)) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			"Path contains disallowed control characters",
		);
	}

	assertNoExternalResources(targetPath);

	if (
		path.isAbsolute(targetPath) ||
		path.win32.isAbsolute(targetPath) ||
		path.posix.isAbsolute(targetPath) ||
		targetPath.startsWith("\\") ||
		/^[A-Za-z]:/.test(targetPath)
	) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			`Absolute paths are not permitted: "${targetPath}"`,
		);
	}

	const rawSegments = targetPath.split(/[/\\]+/);
	for (const segment of rawSegments) {
		if (segment.length === 0 || segment === ".") {
			continue;
		}
		if (segment === "..") {
			throw new ShotgraftError(
				"PATH_CONTAINMENT_ERROR",
				`Parent directory traversal ("..") is not permitted: "${targetPath}"`,
			);
		}
		if (segment.includes(":")) {
			throw new ShotgraftError(
				"PATH_CONTAINMENT_ERROR",
				`Colons and NTFS alternate data streams are not permitted: "${targetPath}"`,
			);
		}
		if (segment.endsWith(".") || segment.endsWith(" ")) {
			throw new ShotgraftError(
				"PATH_CONTAINMENT_ERROR",
				`Trailing dots or spaces are not permitted in path segments: "${targetPath}"`,
			);
		}
		const dotIdx = segment.indexOf(".");
		const baseName = dotIdx === -1 ? segment : segment.slice(0, dotIdx);
		if (WINDOWS_RESERVED_BASENAME.test(baseName)) {
			throw new ShotgraftError(
				"PATH_CONTAINMENT_ERROR",
				`Windows-reserved device name "${baseName}" is not permitted`,
			);
		}
	}

	let canonicalRoot: string;
	try {
		canonicalRoot = fs.realpathSync(workspaceRoot);
	} catch (err) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			`Workspace root does not exist: "${workspaceRoot}"`,
			undefined,
			err,
		);
	}

	const lexicalTarget = path.resolve(canonicalRoot, targetPath);
	if (!isInsideRoot(canonicalRoot, lexicalTarget, allowRoot)) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			`Path escapes workspace root: "${targetPath}"`,
		);
	}

	const realTarget = resolveWithDeepestExistingAncestor(lexicalTarget);
	if (!isInsideRoot(canonicalRoot, realTarget, allowRoot)) {
		throw new ShotgraftError(
			"PATH_CONTAINMENT_ERROR",
			`Resolved path escapes workspace root via symlink: "${targetPath}"`,
		);
	}

	return realTarget;
}
