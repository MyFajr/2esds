/**
 * Pure stylesheet assembly from a RenderPlan (Stage 4.3–4.4 integration).
 * Emits scoped CSS text only — no DOM injection here.
 */

import { buildPaletteCssVariables, buildSemanticClassRules } from "../palette/engine";
import { buildStructuralCssVariables, buildStructuralClassRules } from "../palette/structural";
import { buildBackgroundCssVariables, buildBackgroundScopeRule } from "../background/engine";
import type { RenderPlan } from "./types";
import { buildCalloutStyles } from "./callout-styles";
import { isSafeCssVariableName, isSafeDeclarationValue, sanitizeScopeSelector } from "./css-emit";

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
		.filter(([k, v]) => isSafeCssVariableName(k) && isSafeDeclarationValue(v))
		.map(([k, v]) => `${k}:${v};`)
		.join("");
	return `${scopeSelector}{${body}}`;
}

/**
 * Build the full scoped stylesheet for a render plan.
 * Namespace: --esds-* variables and .esds-root scope only.
 */
// prettier-ignore
export function buildScopedStylesheet(
	plan: RenderPlan,
	scopeSelector: string = `.${ESDS_ROOT_CLASS}`,
): string {
	const scope = sanitizeScopeSelector(scopeSelector);
	const paletteVars =
		plan.paletteId === undefined ? {} : buildPaletteCssVariables(plan);
	const structuralVars =
		plan.paletteId === undefined
			? {}
			: buildStructuralCssVariables({
					typography: plan.typography,
					surfaces: plan.surfaces,
					borders: plan.borders,
					spacing: plan.spacing,
					...(plan.structural ? { structural: plan.structural } : {}),
					...(plan.code ? { code: plan.code } : {}),
					...(plan.mermaid ? { mermaid: plan.mermaid } : {}),
				});
	const backgroundVars =
		plan.backgroundId === undefined ? {} : buildBackgroundCssVariables(plan);
	const merged = { ...paletteVars, ...structuralVars, ...backgroundVars };

	const parts = [cssVariablesToRule(scope, merged)];
	if (plan.backgroundId !== undefined) {
		parts.push(buildBackgroundScopeRule(scope));
	}
	if (plan.paletteId !== undefined) {
		parts.push(buildSemanticClassRules(scope), buildStructuralClassRules(scope));
		parts.push(
			buildCalloutStyles(scope, {
				...(plan.callouts ? { callouts: plan.callouts } : {}),
				semanticStyles: plan.semanticStyles,
				...(plan.hostApiVersion === undefined ? {} : { hostApiVersion: plan.hostApiVersion }),
			}),
		);
	}
	return parts.join("");
};

/**
 * List of CSS variable names owned by ESDS (for cleanup).
 */
// prettier-ignore
export function listOwnedCssVariableNames(plan: RenderPlan): readonly string[] {
	return Object.keys({
		...(plan.paletteId === undefined ? {} : buildPaletteCssVariables(plan)),
		...(plan.paletteId === undefined
			? {}
			: buildStructuralCssVariables({
					typography: plan.typography,
					surfaces: plan.surfaces,
					borders: plan.borders,
					spacing: plan.spacing,
					...(plan.structural ? { structural: plan.structural } : {}),
					...(plan.code ? { code: plan.code } : {}),
					...(plan.mermaid ? { mermaid: plan.mermaid } : {}),
				})),
		...(plan.backgroundId === undefined ? {} : buildBackgroundCssVariables(plan)),
	});
};
