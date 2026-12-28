import { setImmediate as nextTurn } from "node:timers/promises";

// One request renders while one more uploads or waits for it.
const MAX_ADMITTED = 2;

// A render can block the process, so a client may have left without the process
// having seen it yet. The first turn can run before the next look at the network,
// the second follows the look that reads the disconnect, and the socket's "close"
// is emitted only at the end of that round, so the third is the first to see it.
const TURNS_TO_SEE_A_DISCONNECT = 3;

export type InTurn = <T>(
	task: () => Promise<T>,
	signal: AbortSignal,
) => Promise<T>;

function unlessAborted(
	promise: Promise<void>,
	signal: AbortSignal,
): Promise<void> {
	return new Promise((resolve, reject) => {
		signal.throwIfAborted();
		const abandon = () => reject(signal.reason);
		signal.addEventListener("abort", abandon, { once: true });
		promise.then(() => {
			signal.removeEventListener("abort", abandon);
			resolve();
		});
	});
}

export function createRenderQueue() {
	let admitted = 0;
	// Settles when every earlier turn is over. It never rejects, and holds no task,
	// so a client that left does not keep its upload alive.
	let last: Promise<void> = Promise.resolve();

	const inTurn: InTurn = async (task, signal) => {
		let release!: () => void;
		const done = new Promise<void>((resolve) => {
			release = resolve;
		});
		const previous = last;
		// Also waits for the earlier turns, so giving up early lets nobody overtake.
		last = previous.then(() => done);
		try {
			await unlessAborted(previous, signal);
			for (let turn = 0; turn < TURNS_TO_SEE_A_DISCONNECT; turn++) {
				await nextTurn();
			}
			signal.throwIfAborted();
			return await task();
		} finally {
			release();
		}
	};

	return {
		admit<T>(work: (inTurn: InTurn) => Promise<T>): Promise<T> | null {
			if (admitted >= MAX_ADMITTED) return null;
			admitted += 1;
			return (async () => work(inTurn))().finally(() => {
				admitted -= 1;
			});
		},
	};
}

export type RenderQueue = ReturnType<typeof createRenderQueue>;
