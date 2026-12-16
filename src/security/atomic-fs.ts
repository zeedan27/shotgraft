import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ShotgraftError } from "../contracts/envelopes.js";
import {
	getShotSpecErrorCode,
	type ShotSpec,
	ShotSpecSchema,
} from "../contracts/shot-spec.js";
import {
	assertFileSizeWithinLimit,
	MAX_INPUT_FILE_BYTES,
} from "./input-guard.js";
import { resolveContainedPath } from "./path-containment.js";

export function readContainedFile(
	workspaceRoot: string,
	relPath: string,
	maxBytes: number = MAX_INPUT_FILE_BYTES,
): Buffer {
	const resolved = resolveContainedPath(workspaceRoot, relPath);

	let fd: number;
	try {
		fd = fs.openSync(resolved, "r");
	} catch (err) {
		const code = (err as NodeJS.ErrnoException).code;
		if (code === "ENOENT") {
			throw new ShotgraftError(
				"FILE_NOT_FOUND",
				`File not found: "${relPath}"`,
				{ path: relPath },
				err,
			);
		}
		if (code === "EISDIR") {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Expected a file but found directory: "${relPath}"`,
				{ path: relPath },
				err,
			);
		}
		throw new ShotgraftError(
			"FILE_NOT_FOUND",
			`Unable to open file "${relPath}"`,
			{ path: relPath },
			err,
		);
	}

	try {
		const stat = fs.fstatSync(fd);
		if (!stat.isFile()) {
			throw new ShotgraftError(
				"VALIDATION_ERROR",
				`Expected a file but found non-file: "${relPath}"`,
				{ path: relPath },
			);
		}

		assertFileSizeWithinLimit(stat.size, maxBytes);

		const chunkSize = 65_536;
		const chunks: Buffer[] = [];
		let totalBytes = 0;
		const scratch = Buffer.allocUnsafe(chunkSize);

		while (true) {
			const bytesRead = fs.readSync(fd, scratch, 0, chunkSize, null);
			if (bytesRead === 0) {
				break;
			}
			totalBytes += bytesRead;
			assertFileSizeWithinLimit(totalBytes, maxBytes);
			chunks.push(Buffer.from(scratch.subarray(0, bytesRead)));
		}

		return Buffer.concat(chunks, totalBytes);
	} finally {
		fs.closeSync(fd);
	}
}

export function writeFileAtomic(
	targetPath: string,
	data: string | Uint8Array,
): void {
	const dir = path.dirname(targetPath);
	fs.mkdirSync(dir, { recursive: true });

	const tempPath = path.join(
		dir,
		`.shotgraft-tmp-${process.pid}-${crypto.randomBytes(6).toString("hex")}`,
	);

	try {
		fs.writeFileSync(tempPath, data, { mode: 0o600 });
		fs.renameSync(tempPath, targetPath);
	} finally {
		if (fs.existsSync(tempPath)) {
			try {
				fs.unlinkSync(tempPath);
			} catch {
				// Best-effort cleanup of orphaned temp file
			}
		}
	}
}

export function readShotSpecSidecar(
	workspaceRoot: string,
	relPath: string,
): ShotSpec {
	const raw = readContainedFile(workspaceRoot, relPath);
	let parsedJson: unknown;
	try {
		parsedJson = JSON.parse(raw.toString("utf8"));
	} catch (err) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`Invalid JSON in ShotSpec sidecar "${relPath}"`,
			{ path: relPath },
			err,
		);
	}

	const result = ShotSpecSchema.safeParse(parsedJson);
	if (!result.success) {
		throw new ShotgraftError(
			getShotSpecErrorCode(result.error.issues),
			`Invalid ShotSpec sidecar "${relPath}": ${result.error.issues[0]?.message ?? "schema mismatch"}`,
			{ path: relPath, issues: result.error.issues },
		);
	}
	return result.data;
}
