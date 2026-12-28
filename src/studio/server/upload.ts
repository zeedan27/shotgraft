import type { IncomingMessage } from "node:http";
import { ShotgraftError } from "../../contracts/envelopes.js";
import type { ShotSpecInput } from "../../contracts/shot-spec.js";
import type { ComposeSlotInput } from "../../renderer/pipeline.js";
import { assertFileSizeWithinLimit } from "../../security/input-guard.js";
import {
	STUDIO_FORM_FIELDS,
	STUDIO_LIMITS,
	type StudioSlots,
	StudioSlotsSchema,
} from "../contract.js";

export function declaresTooLarge(request: IncomingMessage): boolean {
	return Number(request.headers["content-length"]) > STUDIO_LIMITS.maxBodyBytes;
}

function bodyTooLarge(): ShotgraftError {
	return new ShotgraftError(
		"PIXEL_LIMIT_EXCEEDED",
		`The upload is larger than ${STUDIO_LIMITS.maxBodyBytes} bytes.`,
	);
}

export function readBody(
	request: IncomingMessage,
	signal: AbortSignal,
): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		signal.throwIfAborted();
		if (declaresTooLarge(request)) {
			reject(bodyTooLarge());
			return;
		}

		let chunks: Buffer[] = [];
		let received = 0;
		const stop = () => {
			request.off("data", onData);
			request.off("end", onEnd);
			signal.removeEventListener("abort", onAbort);
			chunks = [];
		};
		const onData = (chunk: Buffer) => {
			received += chunk.length;
			if (received > STUDIO_LIMITS.maxBodyBytes) {
				stop();
				reject(bodyTooLarge());
				return;
			}
			chunks.push(chunk);
		};
		const onEnd = () => {
			const body = Buffer.concat(chunks);
			stop();
			resolve(body);
		};
		const onAbort = () => {
			stop();
			reject(signal.reason);
		};
		signal.addEventListener("abort", onAbort);
		request.on("end", onEnd);
		request.on("data", onData);
	});
}

function invalid(message: string, cause?: unknown): ShotgraftError {
	return new ShotgraftError("VALIDATION_ERROR", message, undefined, cause);
}

async function readForm(
	body: Buffer,
	contentType: string | undefined,
): Promise<FormData> {
	// formData() also accepts urlencoded bodies, so the type is checked here.
	if (!/^multipart\/form-data\s*;/i.test(contentType ?? "")) {
		throw invalid("The request must be multipart/form-data.");
	}
	try {
		return await new Response(body as Buffer<ArrayBuffer>, {
			headers: { "content-type": contentType as string },
		}).formData();
	} catch (error) {
		if (!(error instanceof TypeError)) throw error;
		throw invalid("The form data could not be read.", error);
	}
}

function onlyText(form: FormData, name: string): string {
	const values = form.getAll(name);
	const [value] = values;
	if (values.length !== 1 || typeof value !== "string") {
		throw invalid(`The form needs exactly one "${name}" text field.`);
	}
	return value;
}

function parseJson(text: string, name: string): unknown {
	try {
		return JSON.parse(text);
	} catch (error) {
		throw invalid(`The "${name}" field is not valid JSON.`, error);
	}
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

// The engine validates the rest, as it does for library callers.
function parseSpec(text: string): Partial<ShotSpecInput> {
	const spec = parseJson(text, STUDIO_FORM_FIELDS.spec);
	if (!isObject(spec)) throw invalid('The "spec" field must be a JSON object.');
	// Both name files on disk, which a browser request must never do.
	delete spec.inputs;
	if (isObject(spec.typography)) delete spec.typography.iconPath;
	return spec as Partial<ShotSpecInput>;
}

function parseSlots(text: string): StudioSlots {
	const parsed = StudioSlotsSchema.safeParse(
		parseJson(text, STUDIO_FORM_FIELDS.slots),
	);
	if (!parsed.success) {
		throw invalid(
			parsed.error.issues
				.map(
					(issue) =>
						`${[STUDIO_FORM_FIELDS.slots, ...issue.path].join(".")}: ${issue.message}`,
				)
				.join("; "),
		);
	}
	return parsed.data;
}

export async function parseUpload(
	body: Buffer,
	contentType: string | undefined,
): Promise<{ spec: Partial<ShotSpecInput>; slots: ComposeSlotInput[] }> {
	const form = await readForm(body, contentType);
	const known: string[] = Object.values(STUDIO_FORM_FIELDS);
	if ([...form.keys()].some((name) => !known.includes(name))) {
		throw invalid("The form has an unknown field.");
	}

	const spec = parseSpec(onlyText(form, STUDIO_FORM_FIELDS.spec));
	const requested = parseSlots(onlyText(form, STUDIO_FORM_FIELDS.slots));
	const images = form.getAll(STUDIO_FORM_FIELDS.image);
	if (images.length !== requested.filter((s) => s.kind === "image").length) {
		throw invalid('The form needs one "image" file for each image slot.');
	}

	const slots: ComposeSlotInput[] = [];
	let next = 0;
	for (const slot of requested) {
		if (slot.kind === "ansi-text") {
			slots.push({ ansiText: slot.text, caption: slot.caption });
			continue;
		}
		const image = images[next++];
		if (image === undefined || typeof image === "string") {
			throw invalid('Each "image" field must be a file.');
		}
		// Checked before the copy, so an oversized file is never duplicated.
		assertFileSizeWithinLimit(image.size);
		slots.push({
			imageBuffer: Buffer.from(await image.arrayBuffer()),
			caption: slot.caption,
		});
	}
	return { spec, slots };
}
