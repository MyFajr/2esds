/**
 * Public API of the semantic markup parser (ADR-004, Package A).
 * Pure TypeScript only: no Obsidian, DOM, network, storage, palettes,
 * colors or CSS.
 */

export { parseSemanticMarkup, parseSemanticMarkupLine } from "./parser";
export type {
	SemanticMarkupDiagnostic,
	SemanticMarkupDiagnosticCode,
	SemanticMarkupSeverity,
	SemanticParseResult,
	SemanticSpan,
	SpanCombinationStatus,
} from "./types";
