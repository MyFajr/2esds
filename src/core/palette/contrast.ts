/**
 * WCAG 2.2 contrast pipeline (Stage 4.3 / P0-E).
 * Pure functions — no DOM. Used to diagnose palette readability.
 *
 * Real pipeline: alpha colours are composited (per role surface, and over
 * white/black page bounds for translucent surfaces) before ratios are
 * computed; the reported ratio is the worst case across candidate
 * backgrounds. Unknown backgrounds or unparseable colours never PASS.
 */

import {
	compositeOver,
	contrastRatioOf,
	parseColorToRgba,
	type RgbaColor,
	type RgbColor,
} from "./color";

/** sRGB channel 0–255 → linear. */
function linearize(channel: number): number {
	const c = channel / 255;
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Parse #RGB / #RRGGBB / #RRGGBBAA to sRGB 0–255 (alpha ignored for contrast). */
export function parseHexColor(input: string): { r: number; g: number; b: number } | null {
	const raw = input.trim();
	const m3 = /^#([0-9a-fA-F]{3})$/.exec(raw);
	if (m3 && m3[1]) {
		const h = m3[1];
		return {
			r: parseInt(h.charAt(0) + h.charAt(0), 16),
			g: parseInt(h.charAt(1) + h.charAt(1), 16),
			b: parseInt(h.charAt(2) + h.charAt(2), 16),
		};
	}
	const m6 = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(raw);
	if (m6 && m6[1]) {
		const h = m6[1];
		return {
			r: parseInt(h.slice(0, 2), 16),
			g: parseInt(h.slice(2, 4), 16),
			b: parseInt(h.slice(4, 6), 16),
		};
	}
	return null;
}

/** Relative luminance (WCAG). */
export function relativeLuminance(hex: string): number | null {
	const rgb = parseHexColor(hex);
	if (!rgb) return null;
	const r = linearize(rgb.r);
	const g = linearize(rgb.g);
	const b = linearize(rgb.b);
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio between two hex colours (lighter/darker). */
export function contrastRatio(foreground: string, background: string): number | null {
	const l1 = relativeLuminance(foreground);
	const l2 = relativeLuminance(background);
	if (l1 === null || l2 === null) return null;
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastLevel = "AA-normal" | "AA-large" | "fail" | "unknown";

/** WCAG 2.2 AA: normal text ≥ 4.5:1, large text ≥ 3:1. */
export function classifyContrast(
	foreground: string,
	background: string,
	options?: { largeText?: boolean },
): { ratio: number | null; level: ContrastLevel; passes: boolean } {
	const ratio = contrastRatio(foreground, background);
	if (ratio === null) {
		return { ratio: null, level: "unknown", passes: false };
	}
	const large = options?.largeText === true;
	if (ratio >= 4.5) {
		return { ratio, level: "AA-normal", passes: true };
	}
	if (large && ratio >= 3) {
		return { ratio, level: "AA-large", passes: true };
	}
	if (ratio >= 3) {
		return { ratio, level: "AA-large", passes: large };
	}
	return { ratio, level: "fail", passes: false };
}

export interface RoleContrastIssue {
	readonly classId: string;
	readonly foreground: string;
	readonly background: string;
	readonly ratio: number | null;
	readonly level: ContrastLevel;
}

/** Opaque page bounds used when a surface itself is translucent. */
const PAGE_BOUNDS: readonly { readonly name: string; readonly rgb: RgbColor }[] = [
	{ name: "white", rgb: { r: 255, g: 255, b: 255 } },
	{ name: "black", rgb: { r: 0, g: 0, b: 0 } },
];

/**
 * Worst-case WCAG ratio of a (possibly translucent) foreground over a
 * (possibly translucent) surface: the surface is composited over white and
 * black page bounds, the foreground over each candidate, and the minimum
 * ratio is reported.
 */
export function worstCaseContrastRatio(foreground: RgbaColor, surface: RgbaColor): number | null {
	const surfaceCandidates: readonly { readonly label: string; readonly rgb: RgbColor }[] =
		surface.a < 1
			? PAGE_BOUNDS.map((b) => ({
					label: `${rgbaLabel(surface)} over ${b.name}`,
					rgb: compositeOver(surface, b.rgb) ?? b.rgb,
				}))
			: [{ label: rgbaLabel(surface), rgb: { r: surface.r, g: surface.g, b: surface.b } }];

	let worst: number | null = null;
	for (const candidate of surfaceCandidates) {
		const composited = compositeOver(foreground, candidate.rgb);
		if (composited === null) return null;
		const ratio = contrastRatioOf(composited, candidate.rgb);
		if (worst === null || ratio < worst) worst = ratio;
	}
	return worst;
}

function rgbaLabel(color: RgbaColor): string {
	return color.a >= 1
		? `rgb(${color.r}, ${color.g}, ${color.b})`
		: `rgba(${color.r}, ${color.g}, ${color.b}, ${color.a})`;
}

export interface ContrastAuditRole {
	readonly color: string;
	/** Per-role surface; falls back to the palette background when absent. */
	readonly surface?: string;
	readonly largeText?: boolean;
}

/**
 * Check each semantic role colour against its effective surface using the
 * real WCAG pipeline (alpha compositing, worst-case bounds). Does not
 * auto-correct palette identity — reports only. Unknown surfaces or
 * unparseable colours yield "unknown" issues and never count as passes.
 */
export function auditSemanticContrast(
	roles: Readonly<Record<string, ContrastAuditRole>>,
	backgroundColor: string | null,
): { readonly issues: readonly RoleContrastIssue[]; readonly passCount: number } {
	const issues: RoleContrastIssue[] = [];
	let passCount = 0;
	for (const [classId, role] of Object.entries(roles)) {
		const surface = role.surface ?? backgroundColor;
		const fg = parseColorToRgba(role.color);
		const surfaceRgba =
			surface === null || surface === undefined ? null : parseColorToRgba(surface);
		const ratio =
			fg === null || surfaceRgba === null ? null : worstCaseContrastRatio(fg, surfaceRgba);
		let level: ContrastLevel;
		let passes: boolean;
		if (ratio === null) {
			level = "unknown";
			passes = false;
		} else if (ratio >= 4.5) {
			level = "AA-normal";
			passes = true;
		} else if (role.largeText === true && ratio >= 3) {
			level = "AA-large";
			passes = true;
		} else {
			level = "fail";
			passes = false;
		}
		if (passes) {
			passCount += 1;
		} else {
			issues.push({
				classId,
				foreground: role.color,
				background: surface ?? "unknown",
				ratio,
				level,
			});
		}
	}
	return { issues, passCount };
}
