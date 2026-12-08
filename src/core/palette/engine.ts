/**
 * Palette Engine (Stage 4.3) — pure conversion of validated palette / render plan
 * into CSS custom property declarations under the --esds-* namespace.
 * No DOM. No Obsidian. No note mutation.
 */

import { semanticClassIds } from "../semantic-classes/ids";
import type { RenderPlan } from "../visualization/types";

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
		vars[`${PREFIX}-role-${id}-color`] = entry.color;
		if (typeof entry.weight === "number") {
			vars[`${PREFIX}-role-${id}-weight`] = String(entry.weight);
		}
		if (typeof entry.size === "number") {
			vars[`${PREFIX}-role-${id}-size`] = `${entry.size}px`;
		}
		if (typeof entry.surface === "string") {
			vars[`${PREFIX}-role-${id}-surface`] = entry.surface;
		}
		if (typeof entry.accent === "string") {
			vars[`${PREFIX}-role-${id}-accent`] = entry.accent;
		}
	}

	// Pass-through known typography numbers if present
	const typo = plan.typography;
	if (typeof typo["bodySize"] === "number") {
		vars[`${PREFIX}-type-body-size`] = `${Number(typo["bodySize"])}px`;
	}
	if (typeof typo["bodyWeight"] === "number") {
		vars[`${PREFIX}-type-body-weight`] = String(Number(typo["bodyWeight"]));
	}
	if (typeof typo["headingWeight"] === "number") {
		vars[`${PREFIX}-type-heading-weight`] = String(Number(typo["headingWeight"]));
	}
	if (typeof typo["titleSize"] === "number") {
		vars[`${PREFIX}-type-title-size`] = `${Number(typo["titleSize"])}px`;
	}

	if (plan.paletteId !== undefined) vars[`${PREFIX}-palette-id`] = plan.paletteId;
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
