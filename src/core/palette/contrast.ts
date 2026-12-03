/**
 * WCAG 2.2 contrast helpers (Stage 4.3).
 * Pure functions — no DOM. Used to diagnose palette readability.
 */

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

/**
 * Check each semantic role colour against a solid background colour.
 * Does not auto-correct palette identity — reports only.
 */
export function auditSemanticContrast(
	roles: Readonly<Record<string, { readonly color: string }>>,
	backgroundColor: string,
	options?: { largeTextIds?: ReadonlySet<string> },
): { readonly issues: readonly RoleContrastIssue[]; readonly passCount: number } {
	const issues: RoleContrastIssue[] = [];
	let passCount = 0;
	const largeIds = options?.largeTextIds;
	for (const [classId, role] of Object.entries(roles)) {
		const largeText = largeIds?.has(classId) === true;
		const result = classifyContrast(role.color, backgroundColor, { largeText });
		if (result.passes) {
			passCount += 1;
		} else {
			issues.push({
				classId,
				foreground: role.color,
				background: backgroundColor,
				ratio: result.ratio,
				level: result.level,
			});
		}
	}
	return { issues, passCount };
}
