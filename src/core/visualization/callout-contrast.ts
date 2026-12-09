/**
 * Callout v1.2 WCAG contrast diagnostics (P0-A/P0-E foundation).
 *
 * Pure computation over the parsed callout contract and semantic roles:
 * title/body text contrast is evaluated against the composited surface.
 * Alpha surfaces are composited over both white and black page bounds and the
 * worst case is reported. Unknown colors never produce a PASS. Diagnostics are
 * advisory warnings; they never mutate CSS.
 */

import {
	compositeOver,
	contrastRatioOf,
	parseColorToRgba,
	type RgbaColor,
	type RgbColor,
} from "../palette/color";
import type { ValidationIssue } from "../palette/types";
import type { SemanticClassId } from "../semantic-classes/ids";
import type { SemanticStyleEntry } from "./types";
import { CALLOUT_FAMILIES, type CalloutFamily } from "./callout-styles";
import { resolveFamilyStyle, type CalloutContract, type CalloutSurface } from "./callout-contract";

const WHITE: RgbColor = { r: 255, g: 255, b: 255 };
const BLACK: RgbColor = { r: 0, g: 0, b: 0 };

export const CALLOUT_CONTRAST_BODY_MIN = 4.5;
export const CALLOUT_CONTRAST_LARGE_MIN = 3;

export interface CalloutContrastInput {
	readonly contract: CalloutContract;
	readonly semanticStyles?: Readonly<Partial<Record<SemanticClassId, SemanticStyleEntry>>>;
	/** Overrides from palette.accessibility when present. */
	readonly minContrastBody?: number;
	readonly minContrastLarge?: number;
}

const ROLE_FALLBACK: Readonly<Record<CalloutFamily, SemanticClassId>> = {
	note: "st-no",
	info: "st-im",
	tip: "st-im",
	warning: "st-wa",
	danger: "st-da",
	success: "st-su",
	question: "st-qu",
	example: "st-ex",
	quote: "st-qt",
	abstract: "st-su",
	bug: "st-da",
	todo: "st-td",
};

const TIP_FALLBACKS: readonly SemanticClassId[] = ["st-im", "st-no", "st-ac"];

function accentOf(
	family: CalloutFamily,
	input: CalloutContrastInput,
): { rgba: ReturnType<typeof parseColorToRgba>; raw: string } | null {
	const style = resolveFamilyStyle(input.contract, family);
	const raw = style.color ?? accentFromRoles(family, input.semanticStyles);
	if (raw === null) return null;
	const rgba = parseColorToRgba(raw);
	return rgba === null ? null : { rgba, raw };
}

function accentFromRoles(
	family: CalloutFamily,
	styles: CalloutContrastInput["semanticStyles"],
): string | null {
	if (!styles) return null;
	const candidates = family === "tip" ? TIP_FALLBACKS : [ROLE_FALLBACK[family]];
	for (const id of candidates) {
		const entry = styles[id];
		if (entry?.color && parseColorToRgba(entry.color)) return entry.color;
	}
	return null;
}

/**
 * Resolve the effective opaque background for contrast math.
 * - solid: the color itself.
 * - alpha/implicit accent wash: composited over white and black; both bounds
 *   are returned (caller evaluates the worst case).
 * - gradient: stop colors PLUS 25/50/75 interpolated samples between
 *   consecutive stops, each composited over both page bounds. This is a
 *   sampling heuristic, not a mathematical proof of the continuous minimum;
 *   gradient contrast therefore remains PARTIAL until interval bounds are used.
 * - transparent: null (host theme owns the surface; not provable here).
 */
function lerpChannel(a: number, b: number, f: number): number {
	return Math.round(a + (b - a) * f);
}

function lerpColor(
	from: RgbColor & { a: number },
	to: RgbColor & { a: number },
	f: number,
): RgbColor & { a: number } {
	return {
		r: lerpChannel(from.r, to.r, f),
		g: lerpChannel(from.g, to.g, f),
		b: lerpChannel(from.b, to.b, f),
		a: from.a + (to.a - from.a) * f,
	};
}

function pushColorBounds(bounds: RgbColor[], c: RgbColor & { a: number }): void {
	if (c.a >= 1) {
		bounds.push({ r: c.r, g: c.g, b: c.b });
	} else {
		bounds.push(compositeOver(c, WHITE) as RgbColor);
		bounds.push(compositeOver(c, BLACK) as RgbColor);
	}
}

function surfaceBounds(
	surface: CalloutSurface | undefined,
	accent: ReturnType<typeof parseColorToRgba>,
): RgbColor[] {
	if (surface === undefined) {
		if (accent === null) return [];
		return [
			compositeOver({ ...accent, a: accent.a * 0.08 }, WHITE) as RgbColor,
			compositeOver({ ...accent, a: accent.a * 0.08 }, BLACK) as RgbColor,
		];
	}
	switch (surface.type) {
		case "transparent":
			return [];
		case "solid": {
			const c = parseColorToRgba(surface.color);
			if (c === null) return [];
			const bounds: RgbColor[] = [];
			pushColorBounds(bounds, c);
			return bounds;
		}
		case "alpha": {
			const c = parseColorToRgba(surface.color);
			if (c === null) return [];
			const washed = { ...c, a: c.a * surface.alpha };
			return [
				compositeOver(washed, WHITE) as RgbColor,
				compositeOver(washed, BLACK) as RgbColor,
			];
		}
		case "gradient": {
			const bounds: RgbColor[] = [];
			const parsed: { color: RgbaColor; positionPct?: number }[] = [];
			for (const stop of surface.stops) {
				const c = parseColorToRgba(stop.color);
				if (c === null) continue;
				parsed.push(
					stop.positionPct === undefined
						? { color: c }
						: { color: c, positionPct: stop.positionPct },
				);
			}
			for (const stop of parsed) pushColorBounds(bounds, stop.color);
			for (let i = 0; i + 1 < parsed.length; i++) {
				const from = parsed[i];
				const to = parsed[i + 1];
				if (from === undefined || to === undefined) continue;
				for (const f of [0.25, 0.5, 0.75]) {
					pushColorBounds(bounds, lerpColor(from.color, to.color, f));
				}
			}
			return bounds;
		}
	}
}

function titleThreshold(style: ReturnType<typeof resolveFamilyStyle>, largeMin: number): number {
	const size = style.typography?.titleSizePx;
	const weight = style.typography?.titleWeight ?? 600;
	if (size !== undefined && (size >= 24 || (size >= 18.66 && weight >= 700))) return largeMin;
	return CALLOUT_CONTRAST_BODY_MIN;
}

/** Worst-case WCAG contrast for one foreground color over the surface bounds. */
function worstContrast(
	foreground: NonNullable<ReturnType<typeof parseColorToRgba>>,
	bounds: RgbColor[],
): number | null {
	if (bounds.length === 0) return null;
	const fg: RgbColor =
		foreground.a >= 1
			? { r: foreground.r, g: foreground.g, b: foreground.b }
			: // Text alpha over an unknown page: evaluate over both bounds via compositing.
				foreground;
	let worst: number | null = null;
	for (const bg of bounds) {
		const ratio = contrastRatioOf(
			foreground.a >= 1 ? fg : (compositeOver(foreground, bg) as RgbColor),
			bg,
		);
		if (worst === null || ratio < worst) worst = ratio;
	}
	return worst;
}

/**
 * Compute per-family contrast diagnostics for the parsed callout contract.
 * Resolved pairs are evaluated; unresolved surfaces produce UNKNOWN diagnostics.
 * Gradient results are sampled approximations, not continuous-minimum proofs.
 */
export function computeCalloutContrastDiagnostics(input: CalloutContrastInput): ValidationIssue[] {
	const issues: ValidationIssue[] = [];
	const bodyMin = input.minContrastBody ?? CALLOUT_CONTRAST_BODY_MIN;
	const largeMin = input.minContrastLarge ?? CALLOUT_CONTRAST_LARGE_MIN;

	for (const family of CALLOUT_FAMILIES) {
		const style = resolveFamilyStyle(input.contract, family);
		const accent = accentOf(family, input);

		// Title against headerSurface when present, else shared surface.
		// An explicit role/surface remains diagnosable even without an accent.
		const titleSurface = style.headerSurface ?? style.surface;
		const titleBounds = surfaceBounds(titleSurface, accent?.rgba ?? null);
		const titleColorRaw = style.titleColor ?? accent?.raw;
		const titleColor = titleColorRaw === undefined ? null : parseColorToRgba(titleColorRaw);
		if (titleColor !== null && titleBounds.length > 0) {
			const threshold = titleThreshold(style, largeMin);
			const ratio = worstContrast(titleColor, titleBounds);
			if (ratio !== null && ratio < threshold) {
				issues.push({
					code: "CALLOUT_CONTRAST_LOW",
					severity: "warning",
					path: `callouts.${family}.titleColor`,
					message: `Title contrast ${ratio.toFixed(2)} is below ${threshold} for family "${family}" on its header/worst-case surface.`,
					safeAction: "keep-diagnostic",
				});
			}
		} else if (titleColor !== null && titleBounds.length === 0) {
			issues.push({
				code: "CALLOUT_CONTRAST_UNKNOWN",
				severity: "warning",
				path: `callouts.${family}.titleColor`,
				message: `Title contrast for family "${family}" cannot be proven (transparent/unresolved header surface).`,
				safeAction: "keep-diagnostic",
			});
		}

		// Body against contentSurface when present, else shared surface.
		const bodySurface = style.contentSurface ?? style.surface;
		const bodyBounds = surfaceBounds(bodySurface, accent?.rgba ?? null);
		const bodyColorRaw = style.bodyColor;
		if (bodyColorRaw !== undefined) {
			const bodyColor = parseColorToRgba(bodyColorRaw);
			if (bodyColor !== null && bodyBounds.length > 0) {
				const ratio = worstContrast(bodyColor, bodyBounds);
				if (ratio !== null && ratio < bodyMin) {
					issues.push({
						code: "CALLOUT_CONTRAST_LOW",
						severity: "warning",
						path: `callouts.${family}.bodyColor`,
						message: `Body contrast ${ratio.toFixed(2)} is below ${bodyMin} for family "${family}" on its content/worst-case surface.`,
						safeAction: "keep-diagnostic",
					});
				}
			} else if (bodyColor !== null && bodyBounds.length === 0) {
				issues.push({
					code: "CALLOUT_CONTRAST_UNKNOWN",
					severity: "warning",
					path: `callouts.${family}.bodyColor`,
					message: `Body contrast for family "${family}" cannot be proven (transparent/unresolved content surface).`,
					safeAction: "keep-diagnostic",
				});
			}
		}

		// Links against content surface. An unresolved surface is UNKNOWN, never PASS.
		if (style.linkColor !== undefined) {
			const linkColor = parseColorToRgba(style.linkColor);
			if (linkColor !== null && bodyBounds.length > 0) {
				const ratio = worstContrast(linkColor, bodyBounds);
				if (ratio !== null && ratio < bodyMin) {
					issues.push({
						code: "CALLOUT_CONTRAST_LOW",
						severity: "warning",
						path: `callouts.${family}.linkColor`,
						message: `Link contrast ${ratio.toFixed(2)} is below ${bodyMin} for family "${family}".`,
						safeAction: "keep-diagnostic",
					});
				}
			} else if (linkColor !== null) {
				issues.push({
					code: "CALLOUT_CONTRAST_UNKNOWN",
					severity: "warning",
					path: `callouts.${family}.linkColor`,
					message: `Link contrast for family "${family}" cannot be proven (transparent/unresolved content surface).`,
					safeAction: "keep-diagnostic",
				});
			}
		}

		// Separator color against the header surface it divides (non-text UI ≥ 3:1).
		// Render semantics: a 1px solid border-block-end under the title.
		if (style.separatorColor !== undefined) {
			const separatorColor = parseColorToRgba(style.separatorColor);
			if (separatorColor !== null && titleBounds.length > 0) {
				const ratio = worstContrast(separatorColor, titleBounds);
				if (ratio !== null && ratio < largeMin) {
					issues.push({
						code: "CALLOUT_CONTRAST_LOW",
						severity: "warning",
						path: `callouts.${family}.separatorColor`,
						message: `Separator contrast ${ratio.toFixed(2)} is below ${largeMin} for family "${family}".`,
						safeAction: "keep-diagnostic",
					});
				}
			} else if (separatorColor !== null) {
				issues.push({
					code: "CALLOUT_CONTRAST_UNKNOWN",
					severity: "warning",
					path: `callouts.${family}.separatorColor`,
					message: `Separator contrast for family "${family}" cannot be proven (unresolved header surface).`,
					safeAction: "keep-diagnostic",
				});
			}
		}

		// Icon color against header/title surface (non-text UI ≥ 3:1)
		if (style.icon?.color !== undefined && style.icon.hidden !== true) {
			const iconColor = parseColorToRgba(style.icon.color);
			if (iconColor !== null && titleBounds.length > 0) {
				const ratio = worstContrast(iconColor, titleBounds);
				if (ratio !== null && ratio < largeMin) {
					issues.push({
						code: "CALLOUT_CONTRAST_LOW",
						severity: "warning",
						path: `callouts.${family}.icon.color`,
						message: `Icon contrast ${ratio.toFixed(2)} is below ${largeMin} for family "${family}".`,
						safeAction: "keep-diagnostic",
					});
				}
			} else if (iconColor !== null) {
				issues.push({
					code: "CALLOUT_CONTRAST_UNKNOWN",
					severity: "warning",
					path: `callouts.${family}.icon.color`,
					message: `Icon contrast for family "${family}" cannot be proven (unresolved header surface).`,
					safeAction: "keep-diagnostic",
				});
			}
		}

		// Border colors against adjacent surfaces (non-text UI ≥ 3:1).
		// Inspect every configured side; side-level color/opacity overrides shared defaults.
		const border = style.border;
		if (border !== undefined && border.mode !== "none") {
			const sides: Array<{
				name: string;
				value: boolean | { color?: string; opacity?: number } | undefined;
			}> =
				border.mode === "logical"
					? [
						{ name: "start", value: border.start ?? true },
						{ name: "end", value: border.end ?? false },
					]
					: border.mode === "sides"
						? [
							{ name: "top", value: border.top },
							{ name: "bottom", value: border.bottom },
							{ name: "start", value: border.start },
							{ name: "end", value: border.end },
						]
						: [{ name: "all", value: true }];
			const adjacentBounds = [...titleBounds, ...bodyBounds];
			for (const side of sides) {
				if (!side.value) continue;
				const sideStyle =
					typeof side.value === "object" && side.value !== null ? side.value : undefined;
				const rawColor = sideStyle?.color ?? border.color ?? accent?.raw;
				if (rawColor === undefined) continue;
				const borderColor = parseColorToRgba(rawColor);
				if (borderColor === null) continue;
				const opacity = sideStyle?.opacity ?? border.opacity;
				const effective =
					opacity !== undefined ? { ...borderColor, a: opacity } : borderColor;
				const path = side.name === "all"
					? `callouts.${family}.border.color`
					: `callouts.${family}.border.${side.name}.color`;
				if (adjacentBounds.length === 0) {
					issues.push({
						code: "CALLOUT_CONTRAST_UNKNOWN",
						severity: "warning",
						path,
						message: `Border contrast for family "${family}" cannot be proven (unresolved adjacent surface).`,
						safeAction: "keep-diagnostic",
					});
					continue;
				}
				const ratio = worstContrast(effective, adjacentBounds);
				if (ratio !== null && ratio < largeMin) {
					issues.push({
						code: "CALLOUT_CONTRAST_LOW",
						severity: "warning",
						path,
						message: `Border contrast ${ratio.toFixed(2)} is below ${largeMin} for family "${family}" on an adjacent surface.`,
						safeAction: "keep-diagnostic",
					});
				}
			}
		}
	}
	return issues;
}
