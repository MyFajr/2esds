/**
 * Application-layer pure helpers (Stage 4.8 logical ops without storage/UI).
 * Adapters call these; nothing here touches Obsidian APIs.
 */

import { validatePaletteV2 } from "../palette/validate";
import { validateBackgroundV1 } from "../background/validate";
import { createDefaultEffectRegistry, type EffectRegistry } from "../effects";
import { buildRenderPlan } from "./build-render-plan";
import { buildScopedStylesheet, listOwnedCssVariableNames } from "./stylesheet";
import type { AdapterCapabilities, RenderPlan, RenderPlanInput, RuntimePolicy } from "./types";
import { DEFAULT_CAPABILITIES, DEFAULT_RUNTIME_POLICY } from "./types";

export interface StyleSession {
	readonly plan: RenderPlan;
	readonly stylesheet: string;
	readonly ownedVariables: readonly string[];
	readonly paletteId?: string;
	readonly backgroundId?: string;
}

export interface SessionInput {
	readonly palette?: unknown;
	readonly background?: unknown;
	readonly capabilities?: AdapterCapabilities;
	readonly policy?: RuntimePolicy;
	readonly registry?: EffectRegistry;
	readonly scopeSelector?: string;
	/** Host Obsidian apiVersion (official public export) — see RenderPlan. */
	readonly hostApiVersion?: string | null;
}

export type SessionResult =
	| { readonly ok: true; readonly session: StyleSession }
	| {
			readonly ok: false;
			readonly paletteIssues: ReturnType<typeof validatePaletteV2>["issues"];
			readonly backgroundIssues: ReturnType<typeof validateBackgroundV1>["issues"];
	  };

/**
 * Validate whichever independent style branches are present and build one scoped session.
 * At least one branch is required; absent branches are omitted, never replaced with placeholders.
 */
// prettier-ignore
export function createStyleSession(input: SessionInput): SessionResult {
	const paletteResult = input.palette === undefined ? null : validatePaletteV2(input.palette);
	const backgroundResult =
		input.background === undefined ? null : validateBackgroundV1(input.background);

	if (
		(!paletteResult && !backgroundResult) ||
		(paletteResult !== null && !paletteResult.ok) ||
		(backgroundResult !== null && !backgroundResult.ok)
	) {
		return {
			ok: false,
			paletteIssues: paletteResult?.issues ?? [],
			backgroundIssues: backgroundResult?.issues ?? [],
		};
	}

	const palette =
		paletteResult && paletteResult.ok ? paletteResult.value : undefined;
	const background =
		backgroundResult && backgroundResult.ok ? backgroundResult.value : undefined;

	const planInput: RenderPlanInput = {
		...(palette
			? {
					palette: {
						id: palette.id,
						semanticRoles: palette.semanticRoles,
						...(palette.typography ? { typography: { ...palette.typography } } : {}),
						...(palette.surfaces ? { surfaces: palette.surfaces } : {}),
						...(palette.borders ? { borders: palette.borders } : {}),
						...(palette.spacing ? { spacing: palette.spacing } : {}),
						...(palette.callouts ? { callouts: { ...palette.callouts } } : {}),
						...(palette.structural ? { structural: { ...palette.structural } } : {}),
						...(palette.code ? { code: { ...palette.code } } : {}),
						...(palette.mermaid ? { mermaid: { ...palette.mermaid } } : {}),
						...(palette.accessibility ? { accessibility: { ...palette.accessibility } } : {}),
						...(palette.paletteEffects ? { paletteEffects: { ...palette.paletteEffects } } : {}),
					},
				}
			: {}),
		...(background
			? {
					background: {
						id: background.id,
						baseColor: background.baseColor,
						composition: background.composition,
						fallback: background.fallback,
					},
				}
			: {}),
		capabilities: input.capabilities ?? DEFAULT_CAPABILITIES,
		policy: input.policy ?? DEFAULT_RUNTIME_POLICY,
		...(input.hostApiVersion === undefined ? {} : { hostApiVersion: input.hostApiVersion }),
	};
	const plan = buildRenderPlan(planInput, input.registry ?? createDefaultEffectRegistry());
	const scope = input.scopeSelector ?? ".esds-root";
	const stylesheet = buildScopedStylesheet(plan, scope);
	const ownedVariables = listOwnedCssVariableNames(plan);

	return {
		ok: true,
		session: {
			plan,
			stylesheet,
			ownedVariables,
			...(palette ? { paletteId: palette.id } : {}),
			...(background ? { backgroundId: background.id } : {}),
		},
	};
};

/** Rebuild a session with a new palette, preserving an optional background branch. */
// prettier-ignore
export function replacePalette(
	backgroundData: unknown,
	newPaletteData: unknown,
	options?: Omit<SessionInput, "palette" | "background">,
): SessionResult {
	return createStyleSession({
		palette: newPaletteData,
		...(backgroundData === undefined ? {} : { background: backgroundData }),
		...options,
	});
};

/** Rebuild a session with a new background, preserving an optional palette branch. */
// prettier-ignore
export function replaceBackground(
	paletteData: unknown,
	newBackgroundData: unknown,
	options?: Omit<SessionInput, "palette" | "background">,
): SessionResult {
	return createStyleSession({
		background: newBackgroundData,
		...(paletteData === undefined ? {} : { palette: paletteData }),
		...options,
	});
};
