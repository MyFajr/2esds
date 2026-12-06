/**
 * Palette Schema v2 types (Stage 3 Extension).
 * Source: TZ docs/phase-3-effects-builder-spec → schemas/palette-schema-v2.md
 * Background fields are forbidden.
 */

import type { SemanticClassId } from "../semantic-classes/ids";

export type PaletteSchemaVersion = "2.0";

export interface PaletteColorRole {
	readonly color: string;
	readonly weight?: number;
	readonly size?: number;
	readonly surface?: string;
	readonly accent?: string;
}

export interface PaletteTypography {
	readonly bodyWeight?: number;
	readonly headingWeight?: number;
	readonly bodySize?: number;
	readonly titleSize?: number;
	readonly [key: string]: unknown;
}

export interface PaletteAccessibility {
	readonly minContrastBody?: number;
	readonly minContrastLarge?: number;
	readonly [key: string]: unknown;
}

/** Validated Palette Schema v2 object (no background fields). */
export interface PaletteV2 {
	readonly schemaVersion: PaletteSchemaVersion;
	readonly type: "esds-palette";
	readonly id: string;
	readonly name: string;
	readonly description?: string;
	readonly author?: string;
	readonly paletteVersion: string;
	readonly metadata?: Readonly<Record<string, unknown>>;
	readonly typography?: PaletteTypography;
	readonly surfaces?: Readonly<Record<string, unknown>>;
	readonly borders?: Readonly<Record<string, unknown>>;
	readonly spacing?: Readonly<Record<string, unknown>>;
	readonly semanticRoles: Readonly<Record<SemanticClassId, PaletteColorRole>>;
	readonly structural?: Readonly<Record<string, unknown>>;
	readonly code?: Readonly<Record<string, unknown>>;
	readonly mermaid?: Readonly<Record<string, unknown>>;
	readonly callouts?: Readonly<Record<string, unknown>>;
	readonly paletteEffects?: Readonly<Record<string, unknown>>;
	readonly accessibility?: PaletteAccessibility;
}

export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
	readonly code: string;
	readonly severity: ValidationSeverity;
	readonly path: string;
	readonly message: string;
	readonly safeAction?: string;
}

export interface ValidationResult<T> {
	readonly ok: boolean;
	readonly value?: T;
	readonly issues: readonly ValidationIssue[];
}
