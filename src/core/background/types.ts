/**
 * Background Schema v1 types (Stage 3 Extension).
 * Source: schemas/background-schema-v1.md
 */

export type BackgroundSchemaVersion = "1.0";

export type CoreEffectType =
	| "solid"
	| "linear"
	| "radial"
	| "conic"
	| "repeating-linear"
	| "repeating-radial"
	| "repeating-conic"
	| string; // extension providers may add more

export interface LayerDescriptor {
	readonly id: string;
	readonly providerId: string;
	readonly effectType: CoreEffectType;
	readonly params: Readonly<Record<string, unknown>>;
	readonly opacity: number;
	readonly blendMode?: string;
	readonly order: number;
	readonly priority: number;
	readonly fallback?: LayerDescriptor | Readonly<Record<string, unknown>>;
}

export interface BackgroundFallback {
	readonly type: "solid";
	readonly color: string;
}

export interface BackgroundV1 {
	readonly schemaVersion: BackgroundSchemaVersion;
	readonly type: "esds-background";
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly author?: string;
	readonly backgroundVersion: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
	readonly baseColor: string;
	readonly composition: {
		readonly layers: readonly LayerDescriptor[];
	};
	readonly fallback: BackgroundFallback;
	readonly capabilities?: readonly string[];
	readonly accessibilityProfile?: Readonly<Record<string, unknown>>;
}

export type { ValidationIssue, ValidationResult } from "../palette/types";
