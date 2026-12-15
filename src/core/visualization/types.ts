/**
 * Pure render-plan types for Stage 4.2.
 * No DOM, Obsidian, or CSS emission here — only the immutable plan model.
 */

import type { SemanticClassId } from "../semantic-classes/ids";
import type { ValidationIssue } from "../palette/types";
import type { LayerDescriptor } from "../background/types";

/** Target presentation surface (adapters may support a subset). */
export type AdapterKind = "reading-view" | "live-preview" | "unknown";

/** Capability flags reported by an adapter or runtime host. */
export interface AdapterCapabilities {
	readonly kind: AdapterKind;
	/** Registered effect provider IDs available at runtime. */
	readonly effectProviders: readonly string[];
	/** Max background layers the adapter will attempt to paint (budget). */
	readonly maxBackgroundLayers: number;
	/** Max total effect cost units; absent values use the desktop-compatible default. */
	readonly maxEffectCostUnits?: number;
	/** Whether CSS custom properties are supported. */
	readonly cssVariables: boolean;
}

/** Conservative default capabilities (Desktop-like). */
export const DEFAULT_CAPABILITIES: AdapterCapabilities = Object.freeze({
	kind: "unknown",
	effectProviders: ["esds.core"],
	maxBackgroundLayers: 8,
	cssVariables: true,
});

/** Runtime policy knobs (Stage 3 ADR-009 aligned; numeric budgets left open). */
export interface RuntimePolicy {
	/** Drop layers with priority below this threshold when over budget. */
	readonly minLayerPriority?: number;
	/** If true, unknown providers cause layer skip rather than plan failure. */
	readonly softUnknownProviders: boolean;
}

export const DEFAULT_RUNTIME_POLICY: RuntimePolicy = Object.freeze({
	softUnknownProviders: true,
});

/** Semantic style entry for one Stage-2 class ID. */
export interface SemanticStyleEntry {
	readonly classId: SemanticClassId;
	readonly color: string;
	readonly weight?: number;
	readonly size?: number;
	readonly surface?: string;
	readonly accent?: string;
}

/** Resolved background layer ready for an adapter (CSS-safe values only). */
export interface PlannedBackgroundLayer {
	readonly id: string;
	readonly providerId: string;
	readonly effectType: string;
	readonly params: Readonly<Record<string, unknown>>;
	readonly opacity: number;
	readonly blendMode: string;
	readonly order: number;
	readonly priority: number;
	readonly status: "applied" | "skipped" | "degraded";
	readonly reason?: string;
}

/** Immutable render plan produced by the builder. */
export interface RenderPlan {
	readonly version: "1.0";
	readonly paletteId?: string;
	readonly backgroundId?: string;
	readonly adapterKind: AdapterKind;
	/** Styles keyed by the 30 semantic class IDs present in the palette. */
	readonly semanticStyles: Readonly<Record<SemanticClassId, SemanticStyleEntry>>;
	/** Typography tokens copied from the palette when present. */
	readonly typography: Readonly<Record<string, unknown>>;
	/** Surfaces / borders / spacing tokens (pass-through, no invention). */
	readonly surfaces: Readonly<Record<string, unknown>>;
	readonly borders: Readonly<Record<string, unknown>>;
	readonly spacing: Readonly<Record<string, unknown>>;
	readonly structural?: Readonly<Record<string, unknown>>;
	readonly code?: Readonly<Record<string, unknown>>;
	readonly mermaid?: Readonly<Record<string, unknown>>;
	/** Planned background layers after registry + budget filtering. */
	readonly backgroundLayers: readonly PlannedBackgroundLayer[];
	/** Solid fallback colour for constrained environments. */
	readonly backgroundFallback?: { readonly type: "solid"; readonly color: string };
	readonly baseColor?: string;
	/** Palette callout tokens when present on the validated palette. */
	readonly callouts?: Readonly<Record<string, unknown>>;
	/**
	 * Host Obsidian apiVersion (official public export). Drives the
	 * version-adaptive --callout-color serialization (ADR-012); absent or
	 * unparseable versions fall back to the legacy triplet, unproven.
	 */
	readonly hostApiVersion?: string | null;
	/** Validated accessibility thresholds retained as metadata (P0-C chain). */
	readonly accessibility?: Readonly<Record<string, unknown>>;
	/** Palette effects retained as metadata-only (ADR-011 disposition). */
	readonly paletteEffects?: Readonly<Record<string, unknown>>;
	/** Diagnostics accumulated during plan construction. */
	readonly diagnostics: readonly ValidationIssue[];
	/** Layer / role IDs that were skipped. */
	readonly skipped: readonly string[];
	/** Layer / role IDs that were degraded (fallback used). */
	readonly degraded: readonly string[];
}

/** Input to the pure builder (already validated upstream). */
export interface RenderPlanInput {
	readonly palette?: {
		readonly id: string;
		readonly semanticRoles: Readonly<
			Record<
				string,
				{
					readonly color: string;
					readonly weight?: number;
					readonly size?: number;
					readonly surface?: string;
					readonly accent?: string;
				}
			>
		>;
		readonly typography?: Readonly<Record<string, unknown>>;
		readonly surfaces?: Readonly<Record<string, unknown>>;
		readonly borders?: Readonly<Record<string, unknown>>;
		readonly spacing?: Readonly<Record<string, unknown>>;
		readonly callouts?: Readonly<Record<string, unknown>>;
		readonly structural?: Readonly<Record<string, unknown>>;
		readonly code?: Readonly<Record<string, unknown>>;
		readonly mermaid?: Readonly<Record<string, unknown>>;
		readonly accessibility?: Readonly<Record<string, unknown>>;
		readonly paletteEffects?: Readonly<Record<string, unknown>>;
	};
	readonly background?: {
		readonly id: string;
		readonly baseColor: string;
		readonly composition: { readonly layers: readonly LayerDescriptor[] };
		readonly fallback: { readonly type: "solid"; readonly color: string };
	};
	readonly capabilities?: AdapterCapabilities;
	readonly policy?: RuntimePolicy;
	/** Host Obsidian apiVersion (official public export) — see RenderPlan. */
	readonly hostApiVersion?: string | null;
}
