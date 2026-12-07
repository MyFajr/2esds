/**
 * Parser v1 types for the ADR-004 inline bracketed span grammar.
 * Pure TypeScript: no Obsidian, DOM, Node, network or storage APIs.
 */

import type { SemanticClassId, SemanticCombinationStatus } from "../semantic-classes";

/** Severity of a semantic markup diagnostic. */
export type SemanticMarkupSeverity = "error" | "warning" | "info";

/** Stable machine-readable diagnostic codes of the semantic markup parser. */
export type SemanticMarkupDiagnosticCode =
	| "st-markup-malformed"
	| "st-markup-unknown-id"
	| "st-markup-duplicate-id"
	| "st-markup-disallowed-combination"
	| "st-markup-contextual-combination"
	| "st-markup-undecided-combination"
	| "st-markup-nested-span"
	| "st-markup-empty-content";

/** One diagnostic attached to a source range; never mutates the source. */
export interface SemanticMarkupDiagnostic {
	readonly code: SemanticMarkupDiagnosticCode;
	readonly severity: SemanticMarkupSeverity;
	readonly message: string;
	/** Half-open range in the parsed source text. */
	readonly start: number;
	readonly end: number;
	/** Recognized or raw tokens involved; empty when not applicable. */
	readonly classIds: readonly string[];
}

/** Aggregated pair-combination status for one span's class set. */
export type SpanCombinationStatus = SemanticCombinationStatus;

/** One recognized inline semantic span of the ADR-004 grammar. */
export interface SemanticSpan {
	/** Canonical class IDs in canonical registry order. */
	readonly classIds: readonly SemanticClassId[];
	/** Aggregated combination status across all distinct pairs of classIds. */
	readonly combinationStatus: SpanCombinationStatus;
	/** Offset of the opening `[` in the source. */
	readonly start: number;
	/** Offset just past the closing `}` in the source. */
	readonly end: number;
	/** Offset of the first content character (right after `[`). */
	readonly contentStart: number;
	/** Offset just past the last content character (right before `]`). */
	readonly contentEnd: number;
	/** Raw inline content between the brackets. */
	readonly content: string;
}

/** Deterministic parse result for a source text or line. */
export interface SemanticParseResult {
	/** Recognized spans, ordered by start offset, non-overlapping. */
	readonly spans: readonly SemanticSpan[];
	/** Diagnostics ordered by start, then code; source is never modified. */
	readonly diagnostics: readonly SemanticMarkupDiagnostic[];
}
