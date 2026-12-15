import { ShotgraftError } from "../contracts/envelopes.js";

export const MAX_ANSI_TEXT_LENGTH = 32_768;

export interface AnsiSpan {
	text: string;
	color: string | undefined;
	bold: boolean;
	dim: boolean;
	italic: boolean;
}

const ANSI_16_PALETTE: Record<number, string> = {
	30: "#1e293b",
	31: "#ef4444",
	32: "#22c55e",
	33: "#eab308",
	34: "#3b82f6",
	35: "#a855f7",
	36: "#06b6d4",
	37: "#e2e8f0",
	90: "#64748b",
	91: "#f87171",
	92: "#4ade80",
	93: "#facc15",
	94: "#60a5fa",
	95: "#c084fc",
	96: "#22d3ee",
	97: "#f8fafc",
};

function xterm256ToHex(index: number): string {
	const clamped = Math.max(0, Math.min(255, Math.trunc(index)));
	if (clamped < 16) {
		const code = clamped < 8 ? 30 + clamped : 90 + (clamped - 8);
		return ANSI_16_PALETTE[code] ?? "#e2e8f0";
	}
	if (clamped >= 232) {
		const gray = 8 + (clamped - 232) * 10;
		const h = gray.toString(16).padStart(2, "0");
		return `#${h}${h}${h}`;
	}
	const cube = clamped - 16;
	const rIdx = Math.floor(cube / 36);
	const gIdx = Math.floor((cube % 36) / 6);
	const bIdx = cube % 6;
	const levels = [0, 95, 135, 175, 215, 255];
	const r = (levels[rIdx] ?? 0).toString(16).padStart(2, "0");
	const g = (levels[gIdx] ?? 0).toString(16).padStart(2, "0");
	const b = (levels[bIdx] ?? 0).toString(16).padStart(2, "0");
	return `#${r}${g}${b}`;
}

function rgbBytesToHex(r: number, g: number, b: number): string {
	const cr = Math.max(0, Math.min(255, Math.trunc(r)))
		.toString(16)
		.padStart(2, "0");
	const cg = Math.max(0, Math.min(255, Math.trunc(g)))
		.toString(16)
		.padStart(2, "0");
	const cb = Math.max(0, Math.min(255, Math.trunc(b)))
		.toString(16)
		.padStart(2, "0");
	return `#${cr}${cg}${cb}`;
}

export function parseAnsiToLines(ansiText: string): AnsiSpan[][] {
	if (ansiText.length > MAX_ANSI_TEXT_LENGTH) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			`ANSI text length (${ansiText.length}) exceeds ${MAX_ANSI_TEXT_LENGTH} character limit`,
		);
	}

	// Strip OSC sequences and normalize CRLF -> LF
	const normalized = ansiText
		// biome-ignore lint/suspicious/noControlCharactersInRegex: intentional ANSI/OSC escape sequence stripping
		.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "")
		.replaceAll("\r\n", "\n")
		.replaceAll("\r", "\n");

	const lines: AnsiSpan[][] = [];
	const rawLines = normalized.split("\n");

	let color: string | undefined;
	let bold = false;
	let dim = false;
	let italic = false;

	for (const rawLine of rawLines) {
		const spans: AnsiSpan[] = [];
		// Match ECMA-48 CSI sequences (\x1b[...<final>) including colon subparameters
		// biome-ignore lint/suspicious/noControlCharactersInRegex: intentional ANSI CSI parsing
		const csiRegex = /\x1b\[([0-9;:?]*)([@A-Za-z`{|}~])/g;
		let lastIndex = 0;

		const pushText = (chunk: string): void => {
			// biome-ignore lint/suspicious/noControlCharactersInRegex: strip non-printable control chars
			const clean = chunk.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
			if (clean.length === 0) return;
			const prev = spans[spans.length - 1];
			if (
				prev &&
				prev.color === color &&
				prev.bold === bold &&
				prev.dim === dim &&
				prev.italic === italic
			) {
				prev.text += clean;
			} else {
				spans.push({ text: clean, color, bold, dim, italic });
			}
		};

		let match: RegExpExecArray | null = csiRegex.exec(rawLine);
		while (match !== null) {
			if (match.index > lastIndex) {
				pushText(rawLine.slice(lastIndex, match.index));
			}
			lastIndex = csiRegex.lastIndex;

			const paramsRaw = match[1] ?? "";
			const finalChar = match[2] ?? "";
			if (finalChar === "m") {
				const tokens = paramsRaw.length === 0 ? ["0"] : paramsRaw.split(";");

				for (let i = 0; i < tokens.length; i++) {
					const token = tokens[i] ?? "0";
					if (token.includes(":")) {
						const sub = token
							.split(":")
							.map((s) => (s.length === 0 ? 0 : Number.parseInt(s, 10)));
						const head = sub[0] ?? 0;
						if (head === 38) {
							const mode = sub[1];
							if (mode === 5 && sub[2] !== undefined) {
								color = xterm256ToHex(sub[2]);
							} else if (mode === 2) {
								// Supports both 38:2:r:g:b and 38:2:cs:r:g:b
								const offset = sub.length >= 6 ? 3 : 2;
								const r = sub[offset];
								const g = sub[offset + 1];
								const b = sub[offset + 2];
								if (r !== undefined && g !== undefined && b !== undefined) {
									color = rgbBytesToHex(r, g, b);
								}
							}
						}
						continue;
					}

					const code = token.length === 0 ? 0 : Number.parseInt(token, 10);
					if (code === 0) {
						color = undefined;
						bold = false;
						dim = false;
						italic = false;
					} else if (code === 1) {
						bold = true;
					} else if (code === 2) {
						dim = true;
					} else if (code === 3) {
						italic = true;
					} else if (code === 22) {
						bold = false;
						dim = false;
					} else if (code === 23) {
						italic = false;
					} else if (code === 39) {
						color = undefined;
					} else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
						color = ANSI_16_PALETTE[code];
					} else if (code === 38 || code === 48 || code === 58) {
						const modeToken = tokens[i + 1];
						const mode =
							modeToken !== undefined ? Number.parseInt(modeToken, 10) : -1;
						if (mode === 5 && tokens[i + 2] !== undefined) {
							if (code === 38) {
								color = xterm256ToHex(
									Number.parseInt(tokens[i + 2] ?? "0", 10),
								);
							}
							i += 2;
						} else if (
							mode === 2 &&
							tokens[i + 2] !== undefined &&
							tokens[i + 3] !== undefined &&
							tokens[i + 4] !== undefined
						) {
							if (code === 38) {
								color = rgbBytesToHex(
									Number.parseInt(tokens[i + 2] ?? "0", 10),
									Number.parseInt(tokens[i + 3] ?? "0", 10),
									Number.parseInt(tokens[i + 4] ?? "0", 10),
								);
							}
							i += 4;
						}
					}
				}
			}

			match = csiRegex.exec(rawLine);
		}

		if (lastIndex < rawLine.length) {
			pushText(rawLine.slice(lastIndex));
		}

		lines.push(spans);
	}

	return lines;
}
