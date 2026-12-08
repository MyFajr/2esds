/**
 * Palette Engine (Stage 4.3) — pure conversion of validated palette / render plan
 * into CSS custom property declarations under the --esds-* namespace.
 * No DOM. No Obsidian. No note mutation.
 */

import { semanticClassIds } from "../semantic-classes/ids";
import type { RenderPlan } from "../visualization/types";
import {
	emitColorValue,
	emitIdentifier,
	emitPxLength,
	emitUnitlessNumber,
} from "../visualization/css-emit";

/** Map of CSS custom property name → value (already validated colours/tokens). */
export type CssVariableMap = Readonly<Record<string, string>>;

const PREFIX = "--esds";

/**
 * Build CSS variables for semantic roles and shared palette tokens from a plan.
 */
export function buildPaletteCssVariables(plan: RenderPlan): CssVariableMap {
	const vars: Record<string, string> = {};

	for (const id of semanticClassIds) {
		const entry = plan.semanticStyles[id];
		if (!entry) continue;
		const color = emitColorValue(entry.color);
		if (color === null) continue;
		vars[`${PREFIX}-role-${id}-color`] = color;
		const weight =
			entry.weight === undefined ? null : emitUnitlessNumber(entry.weight, 100, 1000);
		if (weight !== null) {
			vars[`${PREFIX}-role-${id}-weight`] = weight;
		}
		const size = entry.size === undefined ? null : emitPxLength(entry.size, 8, 96);
		if (size !== null) {
			vars[`${PREFIX}-role-${id}-size`] = size;
		}
		const surface = entry.surface === undefined ? null : emitColorValue(entry.surface);
		if (surface !== null) {
			vars[`${PREFIX}-role-${id}-surface`] = surface;
		}
		const accent = entry.accent === undefined ? null : emitColorValue(entry.accent);
		if (accent !== null) {
			vars[`${PREFIX}-role-${id}-accent`] = accent;
		}
	}

	// Bounded typography numbers
	const typo = plan.typography;
	const bodySize = emitPxLength(typo["bodySize"], 8, 48);
	if (bodySize !== null) vars[`${PREFIX}-type-body-size`] = bodySize;
	const bodyWeight = emitUnitlessNumber(typo["bodyWeight"], 100, 900);
	if (bodyWeight !== null) vars[`${PREFIX}-type-body-weight`] = bodyWeight;
	const headingWeight = emitUnitlessNumber(typo["headingWeight"], 100, 900);
	if (headingWeight !== null) vars[`${PREFIX}-type-heading-weight`] = headingWeight;
	const titleSize = emitPxLength(typo["titleSize"], 8, 48);
	if (titleSize !== null) vars[`${PREFIX}-type-title-size`] = titleSize;

	const paletteId = emitIdentifier(plan.paletteId);
	if (paletteId !== null) vars[`${PREFIX}-palette-id`] = paletteId;
	return vars;
}

/**
 * CSS rules that map semantic class selectors to variables.
 * Scoped under a root selector (e.g. `.esds-root`).
 * Does not invent new semantic IDs.
 */
export function buildSemanticClassRules(scopeSelector: string): string {
	const lines: string[] = [];
	for (const id of semanticClassIds) {
		lines.push(
			`${scopeSelector} .${id}{` +
				`color:var(${PREFIX}-role-${id}-color);` +
				`font-weight:var(${PREFIX}-role-${id}-weight,inherit);` +
				`font-size:var(${PREFIX}-role-${id}-size,inherit);` +
				`background-color:var(${PREFIX}-role-${id}-surface,transparent);` +
				`box-shadow:inset 3px 0 0 0 var(${PREFIX}-role-${id}-accent,transparent);` +
				`}`,
		);
	}
	return lines.join("");
}
