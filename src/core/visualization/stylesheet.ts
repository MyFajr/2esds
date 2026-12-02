/**
 * Pure stylesheet assembly from a RenderPlan (Stage 4.3–4.4 integration).
 * Emits scoped CSS text only — no DOM injection here.
 */

import { buildPaletteCssVariables, buildSemanticClassRules } from "../palette/engine";
import {
	buildBackgroundCssVariables,
	buildBackgroundScopeRule,
} from "../background/engine";
import type { RenderPlan } from "./types";

/** Default scope class applied by adapters to owned note roots. */
export const ESDS_ROOT_CLASS = "esds-root";

/**
 * Merge CSS variable maps into a single :root-under-scope rule.
 */
export function cssVariablesToRule(
	scopeSelector: string,
	vars: Readonly<Record<string, string>>,
): string {
	const body = Object.entries(vars)
		.map(([k, v]) => `${k}:${v};`)
		.join("");
	return `${scopeSelector}{${body}}`;
}

/**
 * Build the full scoped stylesheet for a render plan.
 * Namespace: --esds-* variables and .esds-root scope only.
 */
export function buildScopedStylesheet(
	plan: RenderPlan,
	scopeSelector: string = `.${ESDS_ROOT_CLASS}`,
): string {
	const paletteVars = buildPaletteCssVariables(plan);
	const backgroundVars = buildBackgroundCssVariables(plan);
	const merged = { ...paletteVars, ...backgroundVars };

	const parts = [
		cssVariablesToRule(scopeSelector, merged),
		buildBackgroundScopeRule(scopeSelector),
		buildSemanticClassRules(scopeSelector),
	];
	return parts.join("");
}

/**
 * List of CSS variable names owned by ESDS (for cleanup).
 */
export function listOwnedCssVariableNames(plan: RenderPlan): readonly string[] {
	return Object.keys({
		...buildPaletteCssVariables(plan),
		...buildBackgroundCssVariables(plan),
	});
}
