export {
	readContainedFile,
	readShotSpecSidecar,
	writeFileAtomic,
} from "./atomic-fs.js";
export {
	assertFileSizeWithinLimit,
	assertNoExternalResources,
	escapeXml,
	MAX_INPUT_FILE_BYTES,
	sanitizeSvgContent,
} from "./input-guard.js";
export type { ResolveContainedPathOptions } from "./path-containment.js";
export { resolveContainedPath } from "./path-containment.js";
