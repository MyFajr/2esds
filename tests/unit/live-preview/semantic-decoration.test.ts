// @vitest-environment happy-dom
/**
 * Package C — Live Preview CM6 decoration tests (ADR-004 inline scope).
 * Covers cursor/selection, edits before/inside/after span, undo/redo, paste,
 * deletion, malformed input, code fences, large documents, viewport movement,
 * parser instrumentation (no full-document rescans) and teardown.
 */

import { describe, expect, it } from "vitest";
import { EditorState, type Extension, type Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { history, undo, redo } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import {
	computeSemanticDecorations,
	createSemanticDecorationViewPlugin,
	type SemanticDecorationDeps,
} from "../../../src/platform/obsidian/live-preview/semantic-decoration";
import { parseSemanticMarkupLine } from "../../../src/core/semantic-markup";

function makeState(text: string, extra: readonly Extension[] = []): EditorState {
	return EditorState.create({
		doc: text,
		extensions: [markdown(), ...extra],
	});
}

type Span = { from: number; to: number; classes: string };

function collect(
	set: {
		between: (
			a: number,
			b: number,
			cb: (f: number, t: number, v: { spec: { class?: string } }) => void,
		) => void;
	},
	doc: Text,
): Span[] {
	const out: Span[] = [];
	set.between(0, doc.length, (from, to, value) => {
		out.push({ from, to, classes: String(value.spec.class ?? "") });
	});
	return out;
}

function decorate(text: string, ranges?: Array<{ from: number; to: number }>): Span[] {
	const state = makeState(text);
	const visible = ranges ?? [{ from: 0, to: text.length }];
	return collect(computeSemanticDecorations(state, visible), state.doc);
}

function viewDecorationCount(
	view: EditorView,
	plugin: ReturnType<typeof createSemanticDecorationViewPlugin>,
): number {
	const instance = view.plugin(plugin) as { decorations: unknown } | null;
	if (!instance) return 0;
	return collect(instance.decorations as Parameters<typeof collect>[0], view.state.doc).length;
}

function mountedView(text: string, extra: readonly Extension[] = []): EditorView {
	const host = document.createElement("div");
	document.body.appendChild(host);
	return new EditorView({
		state: makeState(text, extra),
		parent: host,
	});
}

describe("CM6 semantic decorations", () => {
	it("decorates a span at the correct document offsets", () => {
		const text = "before [определение]{.st-de} after";
		const spans = decorate(text);
		expect(spans).toHaveLength(1);
		const from = text.indexOf("[определение]");
		expect(spans[0]!.from).toBe(from);
		expect(spans[0]!.to).toBe(text.indexOf("]", from) + 1 + "{.st-de}".length);
		expect(spans[0]!.classes).toBe("st-de");
	});

	it("decorates multiple spans and multi-class marks", () => {
		const spans = decorate("[a]{.st-de} mid [b]{.st-im .st-ex}");
		expect(spans).toHaveLength(2);
		expect(spans[1]!.classes).toBe("st-im st-ex");
	});

	it("keeps malformed markup undecorated", () => {
		expect(decorate("[x]{.st-unknown} and {y}")).toHaveLength(0);
	});

	it("never decorates inside fenced code blocks", () => {
		const text = "text [a]{.st-de}\n```\n[b]{.st-ex}\n```\n[c]{.st-im}";
		const spans = decorate(text);
		expect(spans).toHaveLength(2);
		const fenceStart = text.indexOf("```");
		const fenceEnd = text.indexOf("```", fenceStart + 1) + 3;
		for (const span of spans) {
			expect(span.to <= fenceStart || span.from >= fenceEnd).toBe(true);
		}
	});

	it("never decorates inline code", () => {
		const spans = decorate("a `code [x]{.st-de}` tail [b]{.st-de}");
		expect(spans).toHaveLength(1);
		expect(spans[0]!.classes).toBe("st-de");
	});

	it("is viewport-bounded: only requested ranges are scanned", () => {
		const line = "[a]{.st-de} filler text\n";
		const text = line.repeat(1000);
		const viewport = { from: 0, to: line.length * 5 };
		const spans = decorate(text, [viewport]);
		expect(spans).toHaveLength(5);
		expect(spans.every((s) => s.to <= viewport.to)).toBe(true);
	});

	it("performs no full-document rescan on a single keystroke (instrumented)", () => {
		const line = "plain filler text line\n";
		const text = line.repeat(2000);
		let parseCalls = 0;
		const deps: SemanticDecorationDeps = {
			parseLine: (t, o) => {
				parseCalls += 1;
				return parseSemanticMarkupLine(t, o);
			},
		};
		const state = makeState(text);
		const visible = [{ from: 0, to: line.length * 3 }];
		computeSemanticDecorations(state, visible, deps);
		expect(parseCalls).toBe(3);
		const edited = state.update({ changes: { from: 5, insert: "x" } }).state;
		computeSemanticDecorations(edited, visible, deps);
		expect(parseCalls).toBe(6);
		expect(edited.doc.lines).toBe(state.doc.lines);
	});

	it("does not modify the document source text", () => {
		const text = "[a]{.st-de} tail";
		const state = makeState(text);
		computeSemanticDecorations(state, [{ from: 0, to: text.length }]);
		expect(state.doc.toString()).toBe(text);
	});

	it("handles edits before, inside and after a span", () => {
		const plugin = createSemanticDecorationViewPlugin();
		const view = mountedView("pre [a]{.st-de} post", [plugin]);
		expect(viewDecorationCount(view, plugin)).toBe(1);

		view.dispatch({ changes: { from: 0, insert: "xx " } });
		expect(view.state.doc.toString()).toBe("xx pre [a]{.st-de} post");
		expect(viewDecorationCount(view, plugin)).toBe(1);

		view.dispatch({ changes: { from: view.state.doc.length, insert: " tail" } });
		expect(viewDecorationCount(view, plugin)).toBe(1);

		const spanFrom = view.state.doc.toString().indexOf("[a]");
		view.dispatch({ changes: { from: spanFrom + 2, insert: "bc" } });
		expect(view.state.doc.toString()).toBe("xx pre [abc]{.st-de} post tail");
		expect(viewDecorationCount(view, plugin)).toBe(1);
		view.destroy();
	});

	it("supports paste, deletion, undo and redo with decorations following", () => {
		const plugin = createSemanticDecorationViewPlugin();
		const view = mountedView("[a]{.st-de} tail", [plugin, history()]);
		expect(viewDecorationCount(view, plugin)).toBe(1);

		view.dispatch({ changes: { from: view.state.doc.length, insert: " pasted" } });
		expect(viewDecorationCount(view, plugin)).toBe(1);

		const spanFrom = view.state.doc.toString().indexOf("[a]{.st-de}");
		view.dispatch({ changes: { from: spanFrom, to: spanFrom + 12 } });
		expect(view.state.doc.toString()).toBe("tail pasted");
		expect(viewDecorationCount(view, plugin)).toBe(0);

		undo(view);
		expect(view.state.doc.toString()).toBe("[a]{.st-de} tail pasted");
		expect(viewDecorationCount(view, plugin)).toBe(1);

		redo(view);
		expect(viewDecorationCount(view, plugin)).toBe(0);
		view.destroy();
	});

	it("keeps selection changes cheap and decorations stable", () => {
		const plugin = createSemanticDecorationViewPlugin();
		const view = mountedView("[a]{.st-de} tail", [plugin]);
		view.dispatch({ selection: { anchor: 5 } });
		expect(viewDecorationCount(view, plugin)).toBe(1);
		view.dispatch({ selection: { anchor: 0, head: 3 } });
		expect(viewDecorationCount(view, plugin)).toBe(1);
		view.destroy();
	});

	it("tears down cleanly on destroy (reload simulation)", () => {
		const plugin = createSemanticDecorationViewPlugin();
		const view = mountedView("[a]{.st-de} tail", [plugin]);
		view.destroy();
		expect(() => viewDecorationCount(view, plugin)).not.toThrow();

		const fresh = mountedView("plain", [plugin]);
		expect(fresh.state.doc.toString()).toBe("plain");
		expect(viewDecorationCount(fresh, plugin)).toBe(0);
		fresh.destroy();
	});

	it("handles large documents within viewport bounds", () => {
		const line = "[a]{.st-de} some text here\n";
		const text = line.repeat(5000);
		const first = decorate(text, [{ from: 0, to: line.length * 2 }]);
		expect(first).toHaveLength(2);
		const lastFrom = text.length - line.length * 2;
		const last = decorate(text, [{ from: lastFrom, to: text.length }]);
		expect(last).toHaveLength(2);
		expect(last[1]!.from).toBeGreaterThan(lastFrom);
	});

	it("never decorates backslash-escaped markup", () => {
		expect(decorate("\\[a]{.st-le} after")).toHaveLength(0);
	});

	it("keeps case-sensitivity and class hygiene at the adapter boundary", () => {
		expect(decorate("[a]{.ST-DE} and [b]{.st- DE} and [c]{.st-de}")).toHaveLength(1);
	});
});
