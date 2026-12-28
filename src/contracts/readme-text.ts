export function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

export function generatePictureMarkdown(
	darkSrc: string,
	lightSrc: string,
	alt = "Mockup preview",
): string {
	return [
		"<picture>",
		`  <source media="(prefers-color-scheme: dark)" srcset="${escapeXml(darkSrc)}">`,
		`  <source media="(prefers-color-scheme: light)" srcset="${escapeXml(lightSrc)}">`,
		`  <img alt="${escapeXml(alt)}" src="${escapeXml(lightSrc)}">`,
		"</picture>",
	].join("\n");
}

function sortJsonValue(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => sortJsonValue(item));
	}
	if (value !== null && typeof value === "object") {
		const record = value as Record<string, unknown>;
		const sorted: Record<string, unknown> = {};
		for (const key of Object.keys(record).sort()) {
			const v = record[key];
			if (v !== undefined) {
				sorted[key] = sortJsonValue(v);
			}
		}
		return sorted;
	}
	return value;
}

export function canonicalizeShotSpecJson(value: unknown): string {
	return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`;
}
