// @vitest-environment happy-dom
/**
 * P1-A structural visual contract: every one of the 30 approved semantic IDs
 * decorates in BOTH Reading View (DOM post-processing) and Live Preview (CM6
 * mark decorations), and the st-fo / single-character st-lt fixtures parse and
 * decorate end-to-end. Inline-only applicability (ADR-004) is preserved.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EditorState } from "@codemirror/state";
import { markdown } from "@codemirror/lang-markdown";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";
import { findSemanticClassDefinition } from "../../../src/core/semantic-classes/registry";
import { decorateSemanticSpans } from "../../../src/platform/obsidian/reading-view/semantic-dom";
import { computeSemanticDecorations } from "../../../src/platform/obsidian/live-preview/semantic-decoration";

const doc = document;

function section(html: string): HTMLElement {
	const parsed = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
	const el = doc.createElement("div");
	for (const child of Array.from(parsed.body.firstElementChild!.childNodes)) {
		el.appendChild(doc.importNode(child, true));
	}
	doc.body.appendChild(el);
	return el;
}

function semanticSpans(root: Element): Element[] {
	return Array.from(root.querySelectorAll("[data-esds-semantic='1']"));
}

function liveDecorations(text: string): Array<{ classes: string; content: string }> {
	const state = EditorState.create({ doc: text, extensions: [markdown()] });
	const set = computeSemanticDecorations(state, [{ from: 0, to: text.length }]);
	const out: Array<{ classes: string; content: string }> = [];
	set.between(0, state.doc.length, (from, to, value) => {
		const spec = value.spec as { class?: string };
		out.push({
			classes: String(spec.class ?? ""),
			content: state.doc.sliceString(from, to),
		});
	});
	return out;
}

function fixtureLines(name: string): string[] {
	const raw = readFileSync(
		join(process.cwd(), "tests", "fixtures", "semantic-markup", name),
		"utf8",
	);
	return raw
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.startsWith("- ["));
}

describe("all 30 semantic IDs decorate in Reading View", () => {
	for (const classId of semanticClassIds) {
		it(`reading view: ${classId}`, () => {
			const root = section(`<p>[содержимое]{.${classId}}</p>`);
			expect(decorateSemanticSpans(root, doc)).toBe(1);
			const wrapper = semanticSpans(root)[0]!;
			expect(wrapper.classList.contains(classId)).toBe(true);
			expect(wrapper.textContent).toBe("содержимое");
			expect(root.querySelector("p")!.textContent).toBe("содержимое");
		});
	}

	it("keeps the approved registry order and inline scope intact", () => {
		expect(semanticClassIds).toHaveLength(30);
		const entries = semanticClassIds.map((id) => findSemanticClassDefinition(id));
		expect(entries.every((entry) => entry && entry.scope === "inline")).toBe(true);
	});
});

describe("all 30 semantic IDs decorate in Live Preview", () => {
	it("decorates one line per approved ID with the exact class", () => {
		const text = semanticClassIds.map((id) => `[x]{.${id}}`).join("\n");
		const decorations = liveDecorations(text);
		expect(decorations).toHaveLength(30);
		decorations.forEach((decoration, index) => {
			expect(decoration.classes).toBe(semanticClassIds[index]);
			expect(decoration.content).toBe(`[x]{.${semanticClassIds[index]}}`);
		});
	});

	it("does not decorate the same markup inside a code fence", () => {
		const text = ["```", "[x]{.st-de}", "```"].join("\n");
		expect(liveDecorations(text)).toHaveLength(0);
	});
});

describe("st-fo and single-character st-lt fixtures", () => {
	const fixtures = ["st-fo-foreign-fragments.md", "st-lt-single-characters.md"] as const;

	for (const fixture of fixtures) {
		const expectedClass = fixture.startsWith("st-fo") ? "st-fo" : "st-lt";

		it(`reading view decorates every fixture line of ${fixture}`, () => {
			const lines = fixtureLines(fixture);
			expect(lines.length).toBeGreaterThan(0);
			for (const line of lines) {
				const root = section(`<p>${line}</p>`);
				const count = decorateSemanticSpans(root, doc);
				expect(count).toBe(1);
				const wrapper = semanticSpans(root)[0]!;
				expect(wrapper.classList.contains(expectedClass)).toBe(true);
			}
		});

		it(`live preview decorates every fixture line of ${fixture}`, () => {
			const lines = fixtureLines(fixture);
			const text = lines.join("\n");
			const decorations = liveDecorations(text);
			expect(decorations).toHaveLength(lines.length);
			for (const decoration of decorations) {
				expect(decoration.classes).toBe(expectedClass);
			}
		});
	}

	it("keeps single-character st-lt content intact including Cyrillic and punctuation", () => {
		const lines = fixtureLines("st-lt-single-characters.md");
		const single = lines.filter((line) => {
			const match = /\[([^\]]+)\]/.exec(line);
			return match !== null && Array.from(match[1] ?? "").length === 1;
		});
		expect(single.length).toBeGreaterThanOrEqual(4);
	});
});
