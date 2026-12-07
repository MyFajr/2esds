/**
 * Live Preview CM6 semantic decorations (ADR-004, Stage 5).
 *
 * A ViewPlugin that decorates inline bracketed spans `[content]{.st-xx}` in
 * the visible viewport only (no full-document rescans). Code regions come
 * from the syntax tree and are never decorated. Decorations are mark-only:
 * the document text is never modified and the editor stays editable.
 */

import { Decoration, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import { ViewPlugin } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { RangeSetBuilder } from "@codemirror/state";
import { parseSemanticMarkupLine, type SemanticParseResult } from "../../../core/semantic-markup";

type LineParser = (text: string, offset: number) => SemanticParseResult;

export interface SemanticDecorationDeps {
	readonly parseLine?: LineParser;
}

interface SpanRange {
	from: number;
	to: number;
	classIds: readonly string[];
}

function isCodeNode(name: string): boolean {
	return /code/i.test(name) || /HyperMD-codeblock/i.test(name);
}

function collectCodeRanges(
	state: ViewUpdate["state"],
	visibleRanges: readonly { from: number; to: number }[],
): Array<{ from: number; to: number }> {
	const tree = syntaxTree(state);
	const out: Array<{ from: number; to: number }> = [];
	for (const range of visibleRanges) {
		tree.iterate({
			from: range.from,
			to: range.to,
			enter: (node) => {
				if (isCodeNode(node.name)) {
					out.push({ from: node.from, to: node.to });
				}
			},
		});
	}
	return out;
}

function intersects(
	span: { from: number; to: number },
	ranges: ReadonlyArray<{ from: number; to: number }>,
): boolean {
	return ranges.some((r) => span.from < r.to && span.to > r.from);
}

/**
 * Pure decoration computation for the given visible ranges.
 * Exported for deterministic tests (viewport movement, instrumentation).
 */
export function computeSemanticDecorations(
	state: ViewUpdate["state"],
	visibleRanges: readonly { from: number; to: number }[],
	deps: SemanticDecorationDeps = {},
): DecorationSet {
	const parseLine = deps.parseLine ?? parseSemanticMarkupLine;
	const codeRanges = collectCodeRanges(state, visibleRanges);
	const spans: SpanRange[] = [];
	const visitedLines = new Set<number>();
	for (const range of visibleRanges) {
		for (let pos = range.from; pos < range.to;) {
			const line = state.doc.lineAt(pos);
			if (!visitedLines.has(line.number)) {
				visitedLines.add(line.number);
				const result = parseLine(line.text, line.from);
				for (const span of result.spans) {
					const from = span.start;
					const to = span.end;
					if (!intersects({ from, to }, codeRanges)) {
						spans.push({ from, to, classIds: span.classIds });
					}
				}
			}
			if (line.to >= range.to) break;
			pos = line.to + 1;
		}
	}
	const builder = new RangeSetBuilder<Decoration>();
	spans.sort((a, b) => a.from - b.from || a.to - b.to);
	for (const span of spans) {
		if (span.to > span.from) {
			builder.add(span.from, span.to, Decoration.mark({ class: span.classIds.join(" ") }));
		}
	}
	return builder.finish();
}

/**
 * CM6 ViewPlugin providing semantic mark decorations. Teardown happens
 * automatically when the editor is closed or the plugin unloads.
 */
export function createSemanticDecorationViewPlugin(deps: SemanticDecorationDeps = {}) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;

			constructor(view: EditorView) {
				this.decorations = computeSemanticDecorations(view.state, view.visibleRanges, deps);
			}

			update(update: ViewUpdate): void {
				if (update.docChanged || update.viewportChanged) {
					this.decorations = computeSemanticDecorations(
						update.view.state,
						update.view.visibleRanges,
						deps,
					);
				}
			}
		},
		{
			decorations: (value) => value.decorations,
		},
	);
}

const defaultDecorationPlugin = createSemanticDecorationViewPlugin();

/**
 * CM6 extension factory (ADR-004): semantic mark decorations for inline
 * bracketed spans, viewport-bounded, code-excluded, text-preserving.
 */
export function createSemanticDecorationExtension(deps: SemanticDecorationDeps = {}): Extension {
	return deps.parseLine ? createSemanticDecorationViewPlugin(deps) : defaultDecorationPlugin;
}
