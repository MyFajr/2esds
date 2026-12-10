// @vitest-environment happy-dom
/**
 * Package B — Reading View DOM post-processing tests (ADR-004 inline scope).
 * Covers DOM Range handling, nested inline formatting, links/code, tables,
 * lists, quotes, callouts, idempotency and cleanup.
 */

import { describe, expect, it } from "vitest";
import {
	clearSemanticSpans,
	decorateSemanticSpans,
} from "../../../src/platform/obsidian/reading-view/semantic-dom";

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

function spans(root: Element): Element[] {
	return Array.from(root.querySelectorAll("[data-esds-semantic='1']"));
}

describe("reading view semantic decoration", () => {
	it("wraps a simple inline span", () => {
		const root = section("<p>[Определение]{.st-de} термина</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(1);
		const wrapper = spans(root)[0]!;
		expect(wrapper.tagName).toBe("SPAN");
		expect(wrapper.classList.contains("st-de")).toBe(true);
		expect(wrapper.textContent).toBe("Определение");
		expect(root.querySelector("p")!.textContent).toBe("Определение термина");
	});

	it("supports multiple class ids in canonical order", () => {
		const root = section("<p>[x]{.st-im .st-de}</p>");
		decorateSemanticSpans(root, doc);
		const wrapper = spans(root)[0]!;
		expect(Array.from(wrapper.classList)).toEqual(["st-de", "st-im"]);
	});

	it("wraps two adjacent spans in one paragraph", () => {
		const root = section("<p>[a]{.st-de}[b]{.st-ex}</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(2);
		const all = spans(root);
		expect(all).toHaveLength(2);
		expect(all[0]!.textContent).toBe("a");
		expect(all[1]!.textContent).toBe("b");
	});

	it("handles nested inline formatting via DOM Range extraction", () => {
		const root = section("<p>[bo<strong>ld</strong>]{.st-im}!</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(1);
		const wrapper = spans(root)[0]!;
		expect(wrapper.classList.contains("st-im")).toBe(true);
		expect(wrapper.textContent).toBe("bold");
		expect(wrapper.querySelector("strong")).not.toBeNull();
	});

	it("decorates text inside links without touching the anchor", () => {
		const root = section('<p><a href="https://example.com">[ссылка]{.st-so}</a></p>');
		expect(decorateSemanticSpans(root, doc)).toBe(1);
		const anchor = root.querySelector("a")!;
		expect(anchor.getAttribute("href")).toBe("https://example.com");
		expect(anchor.querySelector("[data-esds-semantic]")!.textContent).toBe("ссылка");
	});

	it("never decorates inline code", () => {
		const root = section("<p><code>[x]{.st-de}</code> обычный текст</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
		expect(root.querySelector("code")!.textContent).toBe("[x]{.st-de}");
	});

	it("never decorates fenced code blocks", () => {
		const root = section('<pre><code>let a = "[x]{.st-de}";</code></pre>');
		expect(decorateSemanticSpans(root, doc)).toBe(0);
	});

	it("does not pair brackets across an inline code boundary", () => {
		const root = section("<p>[a <code>x</code>]{.st-de} b</p>");
		decorateSemanticSpans(root, doc);
		expect(spans(root)).toHaveLength(0);
		expect(root.querySelector("p")!.textContent).toBe("[a x]{.st-de} b");
	});

	it("does not pair brackets across paragraphs", () => {
		const root = section("<p>[a</p><p>]{.st-de}</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
	});

	it("does not pair brackets across list items", () => {
		const root = section("<ul><li>[a</li><li>]{.st-de}</li></ul>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
	});

	it("decorates spans inside table cells without styling the table", () => {
		const root = section(
			"<table><tbody><tr><td>[a]{.st-de}</td><td>b</td></tr></tbody></table>",
		);
		expect(decorateSemanticSpans(root, doc)).toBe(1);
		const table = root.querySelector("table")!;
		expect(table.getAttribute("style")).toBeNull();
		expect(table.querySelector("[data-esds-semantic]")!.textContent).toBe("a");
	});

	it("does not pair brackets across table cells", () => {
		const root = section(
			"<table><tbody><tr><td>[a</td><td>]{.st-de}</td></tr></tbody></table>",
		);
		expect(decorateSemanticSpans(root, doc)).toBe(0);
	});

	it("decorates headings and list items", () => {
		const root = section("<h2>[Заголовок]{.st-im}</h2><ul><li>[пункт]{.st-ex}</li></ul>");
		expect(decorateSemanticSpans(root, doc)).toBe(2);
	});

	it("decorates blockquote content", () => {
		const root = section("<blockquote><p>[цитата]{.st-qt}</p></blockquote>");
		expect(decorateSemanticSpans(root, doc)).toBe(1);
	});

	it("preserves native callout structure and decorates its content", () => {
		const root = section(
			'<div class="callout" data-callout="note">' +
				'<div class="callout-title"><div class="callout-title-inner">[Титул]{.st-de}</div></div>' +
				'<div class="callout-content"><p>[текст]{.st-ex}</p></div>' +
				"</div>",
		);
		expect(decorateSemanticSpans(root, doc)).toBe(2);
		const callout = root.querySelector(".callout")!;
		expect(callout.getAttribute("data-callout")).toBe("note");
		expect(
			callout.querySelector(".callout-title-inner [data-esds-semantic]")!.textContent,
		).toBe("Титул");
		expect(callout.querySelector(".callout-content [data-esds-semantic]")!.textContent).toBe(
			"текст",
		);
	});

	it("leaves malformed markup as literal text", () => {
		const root = section("<p>[x]{.st-unknown-id} и [y]{.foo} и {z}</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
		expect(root.querySelector("p")!.textContent).toBe("[x]{.st-unknown-id} и [y]{.foo} и {z}");
	});

	it("is idempotent under repeated post-processing", () => {
		const root = section("<p>[a]{.st-de} <strong>[b]{.st-ex}</strong></p>");
		const first = decorateSemanticSpans(root, doc);
		expect(first).toBe(2);
		const snapshot = root.querySelector("p")!.innerHTML;
		for (let i = 0; i < 3; i += 1) {
			expect(decorateSemanticSpans(root, doc)).toBe(0);
		}
		expect(root.querySelector("p")!.innerHTML).toBe(snapshot);
		expect(spans(root)).toHaveLength(2);
	});

	it("produces no duplicate wrappers for adjacent repeated runs", () => {
		const root = section("<p>[a]{.st-de}</p>");
		decorateSemanticSpans(root, doc);
		decorateSemanticSpans(root, doc);
		const all = root.querySelectorAll(".st-de");
		expect(all).toHaveLength(1);
	});

	it("clearSemanticSpans unwraps wrappers and restores text", () => {
		const root = section("<p>[a <em>b</em>]{.st-de} tail</p>");
		decorateSemanticSpans(root, doc);
		expect(spans(root)).toHaveLength(1);
		expect(clearSemanticSpans(root)).toBe(1);
		expect(spans(root)).toHaveLength(0);
		expect(root.querySelector("p")!.textContent).toBe("a b tail");
		expect(root.querySelector("em")).not.toBeNull();
		expect(clearSemanticSpans(root)).toBe(0);
	});

	it("keeps decoration scoped to the processed element (no cross-note leakage)", () => {
		const a = section("<p>[a]{.st-de}</p>");
		const b = section("<p>[b]{.st-ex}</p>");
		expect(decorateSemanticSpans(a, doc)).toBe(1);
		expect(spans(b)).toHaveLength(0);
		expect(decorateSemanticSpans(b, doc)).toBe(1);
	});

	it("handles Cyrillic, IPA and emoji content", () => {
		const root = section("<p>[тест /θ/ 🎯]{.st-ex}</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(1);
		expect(spans(root)[0]!.textContent).toBe("тест /θ/ 🎯");
	});

	it("returns zero for containers without any bracket markup", () => {
		const root = section("<p>plain text</p><h3>Заголовок</h3>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
	});

	it("keeps backslash-escaped markup literal when the escape survives host rendering", () => {
		const root = section("<p>\\[a]{.st-le} after</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(0);
		expect(root.querySelector("p")!.textContent).toBe("\\[a]{.st-le} after");
	});

	it("decorates only the approved registry classes at the adapter boundary", () => {
		const root = section("<p>[a]{.ST-DE} и [b]{.st- DE} и [c]{.st-de}</p>");
		expect(decorateSemanticSpans(root, doc)).toBe(1);
	});
});
