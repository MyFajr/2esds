/**
 * Application-layer pure helpers (Stage 4.8 logical ops without storage/UI).
 * Adapters call these; nothing here touches Obsidian APIs.
 */

import { validatePaletteV2 } from "../palette/validate";
import { validateBackgroundV1 } from "../background/validate";
import { createDefaultEffectRegistry, type EffectRegistry } from "../effects";
import { buildRenderPlan } from "./build-render-plan";
import { buildScopedStylesheet, listOwnedCssVariableNames } from "./stylesheet";
import type {
	AdapterCapabilities,
	RenderPlan,
	RuntimePolicy,
} from "./types";
import { DEFAULT_CAPABILITIES, DEFAULT_RUNTIME_POLICY } from "./types";

export interface StyleSession {
	readonly plan: RenderPlan;
	readonly stylesheet: string;
	readonly ownedVariables: readonly string[];
	readonly paletteId: string;
	readonly backgroundId: string;
}

export interface SessionInput {
	readonly palette: unknown;
	readonly background: unknown;
	readonly capabilities?: AdapterCapabilities;
	readonly policy?: RuntimePolicy;
	readonly registry?: EffectRegistry;
	readonly scopeSelector?: string;
}

export type SessionResult =
	| { readonly ok: true; readonly session: StyleSession }
	| {
			readonly ok: false;
			readonly paletteIssues: ReturnType<typeof validatePaletteV2>["issues"];
			readonly backgroundIssues: ReturnType<typeof validateBackgroundV1>["issues"];
	  };

/**
 * Validate inputs and build a complete style session (plan + scoped CSS).
 */
export function createStyleSession(input: SessionInput): SessionResult {
	const paletteResult = validatePaletteV2(input.palette);
	const backgroundResult = validateBackgroundV1(input.background);

	if (!paletteResult.ok || !backgroundResult.ok) {
		return {
			ok: false,
			paletteIssues: paletteResult.issues,
			backgroundIssues: backgroundResult.issues,
		};
	}

	const palette = paletteResult.value!;
	const background = backgroundResult.value!;
	const registry = input.registry ?? createDefaultEffectRegistry();
	const capabilities = input.capabilities ?? DEFAULT_CAPABILITIES;
	const policy = input.policy ?? DEFAULT_RUNTIME_POLICY;

	const plan = buildRenderPlan(
		{
			palette: {
				id: palette.id,
				semanticRoles: palette.semanticRoles,
				...(palette.typography ? { typography: { ...palette.typography } } : {}),
				...(palette.surfaces ? { surfaces: palette.surfaces } : {}),
				...(palette.borders ? { borders: palette.borders } : {}),
				...(palette.spacing ? { spacing: palette.spacing } : {}),
				...(palette.callouts ? { callouts: palette.callouts } : {}),
			},
			background: {
				id: background.id,
				baseColor: background.baseColor,
				composition: background.composition,
				fallback: background.fallback,
			},
			capabilities,
			policy,
		},
		registry,
	);

	const scope = input.scopeSelector ?? ".esds-root";
	const stylesheet = buildScopedStylesheet(plan, scope);
	const ownedVariables = listOwnedCssVariableNames(plan);

	return {
		ok: true,
		session: {
			plan,
			stylesheet,
			ownedVariables,
			paletteId: palette.id,
			backgroundId: background.id,
		},
	};
}

/**
 * Rebuild session with a new palette, keeping the same background data.
 */
export function replacePalette(
	backgroundData: unknown,
	newPaletteData: unknown,
	options?: Omit<SessionInput, "palette" | "background">,
): SessionResult {
	return createStyleSession({
		palette: newPaletteData,
		background: backgroundData,
		...options,
	});
}

/**
 * Rebuild session with a new background, keeping the same palette data.
 */
export function replaceBackground(
	paletteData: unknown,
	newBackgroundData: unknown,
	options?: Omit<SessionInput, "palette" | "background">,
): SessionResult {
	return createStyleSession({
		palette: paletteData,
		background: newBackgroundData,
		...options,
	});
}
