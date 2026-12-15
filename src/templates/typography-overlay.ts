import satori from "satori";
import { ShotgraftError } from "../contracts/envelopes.js";
import type { ShotSpec } from "../contracts/shot-spec.js";
import { validateDataImageUri } from "./bezels-desktop.js";
import { getBundledFonts } from "./fonts.js";

export interface TypographyOverlayInput {
	typography: NonNullable<ShotSpec["typography"]>;
	theme: ShotSpec["theme"];
	width: number;
	height: number;
	iconDataUri?: string;
	align?: "left" | "center";
}

interface SatoriVNode {
	type: string;
	props: Record<string, unknown>;
}

export async function renderTypographyOverlay(
	input: TypographyOverlayInput,
): Promise<string> {
	const { typography, theme, width, height } = input;
	if (
		!Number.isFinite(width) ||
		!Number.isFinite(height) ||
		width <= 0 ||
		height <= 0
	) {
		throw new ShotgraftError(
			"VALIDATION_ERROR",
			"Typography overlay width and height must be positive finite numbers",
			{ width, height },
		);
	}
	const validIconUri = validateDataImageUri(input.iconDataUri);

	if (
		!typography.badge &&
		!typography.title &&
		!typography.subtitle &&
		!validIconUri
	) {
		return "";
	}

	const isDark = theme === "dark";
	const titleColor = isDark ? "#f8fafc" : "#0f172a";
	const subtitleColor = isDark ? "#cbd5e1" : "#475569";
	const badgeBg = isDark
		? "rgba(99, 102, 241, 0.22)"
		: "rgba(79, 70, 229, 0.12)";
	const badgeBorder = isDark
		? "1px solid rgba(129, 140, 248, 0.45)"
		: "1px solid rgba(79, 70, 229, 0.35)";
	const badgeColor = isDark ? "#c7d2fe" : "#3730a3";

	const align =
		input.align ?? (typography.position === "left" ? "left" : "center");
	const alignItems = align === "left" ? "flex-start" : "center";
	const textAlign = align === "left" ? "left" : "center";

	const children: SatoriVNode[] = [];

	if (validIconUri || typography.badge) {
		const topRowChildren: SatoriVNode[] = [];
		if (validIconUri) {
			topRowChildren.push({
				type: "img",
				props: {
					src: validIconUri,
					width: 36,
					height: 36,
					style: {
						width: "36px",
						height: "36px",
						borderRadius: "8px",
						objectFit: "contain",
					},
				},
			});
		}
		if (typography.badge) {
			topRowChildren.push({
				type: "div",
				props: {
					style: {
						display: "flex",
						alignItems: "center",
						padding: "6px 14px",
						borderRadius: "9999px",
						backgroundColor: badgeBg,
						border: badgeBorder,
						color: badgeColor,
						fontFamily: "Inter",
						fontSize: "14px",
						fontWeight: 600,
						letterSpacing: "0.04em",
					},
					children: typography.badge,
				},
			});
		}
		children.push({
			type: "div",
			props: {
				style: {
					display: "flex",
					flexDirection: "row",
					alignItems: "center",
					gap: "12px",
					marginBottom:
						typography.title || typography.subtitle ? "14px" : "0px",
				},
				children: topRowChildren,
			},
		});
	}

	if (typography.title) {
		const titleFontSize = height <= 220 ? 40 : 48;
		children.push({
			type: "div",
			props: {
				style: {
					display: "flex",
					color: titleColor,
					fontFamily: "Inter",
					fontSize: `${titleFontSize}px`,
					fontWeight: 600,
					lineHeight: 1.15,
					letterSpacing: "-0.02em",
					textAlign,
					marginBottom: typography.subtitle ? "10px" : "0px",
				},
				children: typography.title,
			},
		});
	}

	if (typography.subtitle) {
		children.push({
			type: "div",
			props: {
				style: {
					display: "flex",
					color: subtitleColor,
					fontFamily: "Inter",
					fontSize: "20px",
					fontWeight: 400,
					lineHeight: 1.4,
					textAlign,
					maxWidth: `${Math.max(240, Math.round(width * 0.88))}px`,
				},
				children: typography.subtitle,
			},
		});
	}

	const root: SatoriVNode = {
		type: "div",
		props: {
			style: {
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				alignItems,
				width: "100%",
				height: "100%",
				fontFamily: "Inter",
			},
			children,
		},
	};

	const fonts = getBundledFonts();
	return await satori(root as Parameters<typeof satori>[0], {
		width: Math.max(1, Math.round(width)),
		height: Math.max(1, Math.round(height)),
		fonts: [...fonts.satoriFonts],
		embedFont: true,
	});
}
