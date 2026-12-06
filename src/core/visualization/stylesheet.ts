/**
 * Pure stylesheet assembly from a RenderPlan (Stage 4.3–4.4 integration).
 * Emits scoped CSS text only — no DOM injection here.
 */

import { buildPaletteCssVariables, buildSemanticClassRules } from "../palette/engine";
import { buildStructuralCssVariables, buildStructuralClassRules } from "../palette/structural";
import { buildBackgroundCssVariables, buildBackgroundScopeRule } from "../background/engine";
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
	const structuralVars = buildStructuralCssVariables({
		typography: plan.typography,
		surfaces: plan.surfaces,
		borders: plan.borders,
		spacing: plan.spacing,
	});
	const backgroundVars = buildBackgroundCssVariables(plan);
	const merged = { ...paletteVars, ...structuralVars, ...backgroundVars };

	const parts = [cssVariablesToRule(scopeSelector, merged)];
	if (plan.backgroundId !== undefined) {
		parts.push(buildBackgroundScopeRule(scopeSelector));
	}
	if (plan.paletteId !== undefined) {
		parts.push(buildSemanticClassRules(scopeSelector), buildStructuralClassRules(scopeSelector));
	}
	return parts.join("");
}

/**
 * List of CSS variable names owned by ESDS (for cleanup).
 */
export function listOwnedCssVariableNames(plan: RenderPlan): readonly string[] {
	return Object.keys({
		...buildPaletteCssVariables(plan),
		...buildStructuralCssVariables({
			typography: plan.typography,
			surfaces: plan.surfaces,
			borders: plan.borders,
			spacing: plan.spacing,
		}),
		...buildBackgroundCssVariables(plan),
	});
}
