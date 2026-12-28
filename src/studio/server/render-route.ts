import type { IncomingMessage } from "node:http";
import { ShotgraftError } from "../../contracts/envelopes.js";
import type { ShotSpecInput } from "../../contracts/shot-spec.js";
import {
	type ComposeSlotInput,
	composeMockup,
	type RenderMockupResult,
	renderHeroBanner,
	renderMockup,
} from "../../renderer/pipeline.js";
import type { InTurn } from "./render-queue.js";
import { parseUpload, readBody } from "./upload.js";

function render(
	spec: Partial<ShotSpecInput>,
	slots: ComposeSlotInput[],
): Promise<RenderMockupResult> {
	const [first] = slots;
	if (first === undefined) return renderHeroBanner(spec);
	if (slots.length > 1) return composeMockup(slots, spec);
	// As in the CLI, a single slot's caption is not drawn.
	return renderMockup(
		first.imageBuffer ?? { ansiText: first.ansiText ?? "" },
		spec,
	);
}

export async function renderRequest(
	request: IncomingMessage,
	signal: AbortSignal,
	inTurn: InTurn,
): Promise<RenderMockupResult> {
	// Read before the turn: an unread body would hide a disconnect.
	const body = await readBody(request, signal);
	return inTurn(async () => {
		const { spec, slots } = await parseUpload(
			body,
			request.headers["content-type"],
		);
		signal.throwIfAborted();
		return render(spec, slots);
	}, signal);
}

export function renderErrorStatus(error: unknown): 400 | 413 | 500 {
	if (!(error instanceof ShotgraftError)) return 500;
	switch (error.code) {
		case "VALIDATION_ERROR":
		case "UNSUPPORTED_FORMAT":
			return 400;
		case "PIXEL_LIMIT_EXCEEDED":
			return 413;
		default:
			return 500;
	}
}
