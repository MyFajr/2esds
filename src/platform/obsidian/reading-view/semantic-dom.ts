/**
 * Reading View semantic markup decoration (ADR-004, Stage 5).
 *
 * Replaces inline bracketed spans `[content]{.st-xx}` in rendered DOM with
 * `<span class="st-xx ...">content</span>` wrappers. Decoration is limited to
 * safe inline scopes (paragraphs, headings, list items, table cells, callout
 * titles) and never touches code, tables' structural styling or native
 * Callout structure. Pure DOM manipulation: no innerHTML, no saved-note
 * mutation, idempotent under repeated post-processing.
 */

import { parseSemanticMarkupLine, type SemanticSpan } from "../../../core/semantic-markup";

/** Attribute marking wrappers produced by this module (idempotency/cleanup). */
export const ESDS_SEMANTIC_ATTR = "data-esds-semantic";

/** Elements whose subtree is never decorated and never spans across. */
const EXCLUDED_TAGS = new Set([
	"code",
	"pre",
	"script",
	"style",
	"template",
	"textarea",
	"svg",
	"math",
]);

/** Inline elements whose text participates in the parseable model of a container. */
const INLINE_TAGS = new Set([
	"a",
	"abbr",
	"b",
	"bdi",
	"bdo",
	"br",
	"cite",
	"data",
	"dfn",
	"em",
	"i",
	"img",
	"ins",
	"kbd",
	"mark",
	"q",
	"s",
	"samp",
	"small",
	"span",
	"strong",
	"sub",
	"sup",
	"time",
	"u",
	"var",
	"wbr",
]);

/** Block scopes considered safe for decoration. */
const CONTAINER_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, td, th, dd, dt, .callout-title-inner";

/** Placeholder replacing non-inline subtrees in the parse model. */
const BOUNDARY = "\uE000";

interface TextPiece {
	node: Text;
	start: number;
	end: number;
}

interface ContainerModel {
	container: Element;
	text: string;
	pieces: TextPiece[];
}

function isContainer(element: Element): boolean {
	try {
		return element.matches(CONTAINER_SELECTOR);
	} catch {
		return false;
	}
}

function buildModel(container: Element): ContainerModel {
	const pieces: TextPiece[] = [];
	let text = "";

	const visit = (node: Node): void => {
		for (let i = 0; i < node.childNodes.length; i += 1) {
			const child = node.childNodes.item(i);
			if (!child) continue;
			if (child.nodeType === child.TEXT_NODE) {
				const value = child.nodeValue ?? "";
				pieces.push({
					node: child as Text,
					start: text.length,
					end: text.length + value.length,
				});
				text += value;
			} else if (child.nodeType === child.ELEMENT_NODE) {
				const el = child as Element;
				const tag = el.tagName.toLowerCase();
				if (
					EXCLUDED_TAGS.has(tag) ||
					!INLINE_TAGS.has(tag) ||
					el.hasAttribute(ESDS_SEMANTIC_ATTR) ||
					isContainer(el)
				) {
					text += BOUNDARY;
				} else {
					visit(el);
				}
			} else {
				text += BOUNDARY;
			}
		}
	};

	visit(container);
	return { container, text, pieces };
}

function resolvePoint(
	model: ContainerModel,
	offset: number,
): { node: Text; offset: number } | null {
	for (const piece of model.pieces) {
		if (offset >= piece.start && offset <= piece.end) {
			return { node: piece.node, offset: offset - piece.start };
		}
	}
	return null;
}

/**
 * Reduce an extracted span fragment to its content window.
 * Deletes syntax characters ("[", "]{...}") and any nodes fully outside the
 * window; recurses into inline elements partially intersecting the window.
 */
function trimFragment(parent: Node, contentStart: number, contentEnd: number): void {
	let offset = 0;
	for (const child of Array.from(parent.childNodes)) {
		if (child.nodeType === child.TEXT_NODE) {
			const value = child.nodeValue ?? "";
			const keepStart = Math.max(contentStart, offset);
			const keepEnd = Math.min(contentEnd, offset + value.length);
			if (keepEnd <= keepStart) {
				parent.removeChild(child);
			} else {
				child.nodeValue = value.slice(keepStart - offset, keepEnd - offset);
			}
			offset += value.length;
		} else if (child.nodeType === child.ELEMENT_NODE) {
			const el = child as Element;
			const length = (el.textContent ?? "").length;
			if (offset + length <= contentStart || offset >= contentEnd) {
				parent.removeChild(child);
			} else {
				trimFragment(el, contentStart - offset, contentEnd - offset);
				if ((el.textContent ?? "").length === 0) {
					parent.removeChild(el);
				}
			}
			offset += length;
		} else {
			parent.removeChild(child);
		}
	}
}

function spanTouchesBoundary(model: ContainerModel, span: SemanticSpan): boolean {
	for (let i = span.contentStart; i < span.contentEnd; i += 1) {
		if (model.text.charAt(i) === BOUNDARY) return true;
	}
	return false;
}

function isInsideExcludedScope(element: Element): boolean {
	let current: Element | null = element;
	while (current) {
		if (EXCLUDED_TAGS.has(current.tagName.toLowerCase())) return true;
		current = current.parentElement;
	}
	return false;
}

/**
 * Replace one parsed span with a class-carrying wrapper span.
 * Returns true when the DOM was modified.
 */
function applySpan(doc: Document, model: ContainerModel, span: SemanticSpan): boolean {
	if (spanTouchesBoundary(model, span)) return false;
	const startPoint = resolvePoint(model, span.start);
	const endPoint = resolvePoint(model, span.end);
	if (!startPoint || !endPoint) return false;

	const range = doc.createRange();
	try {
		range.setStart(startPoint.node, startPoint.offset);
		range.setEnd(endPoint.node, endPoint.offset);
		const fragment = range.extractContents();
		const wrapper = doc.createElement("span");
		wrapper.setAttribute(ESDS_SEMANTIC_ATTR, "1");
		for (const classId of span.classIds) {
			wrapper.classList.add(classId);
		}
		trimFragment(fragment, span.contentStart - span.start, span.contentEnd - span.start);
		wrapper.appendChild(fragment);
		range.insertNode(wrapper);
		return true;
	} catch {
		return false;
	}
}

/**
 * Decorate bracketed semantic spans within a rendered element subtree.
 * Processes deepest safe inline containers only, in reverse document order,
 * so repeated invocation is idempotent. Returns the number of spans wrapped.
 */
export function decorateSemanticSpans(root: Element, doc: Document): number {
	let applied = 0;
	const containers = Array.from(root.querySelectorAll(CONTAINER_SELECTOR)).filter(
		(el) => !isInsideExcludedScope(el),
	);
	for (const container of containers) {
		const model = buildModel(container);
		if (!model.text.includes("[") || !model.text.includes("]{")) continue;
		const result = parseSemanticMarkupLine(model.text, 0);
		if (result.spans.length === 0) continue;
		const ordered = [...result.spans].sort((a, b) => b.start - a.start);
		for (const span of ordered) {
			if (applySpan(doc, model, span)) applied += 1;
		}
	}
	return applied;
}

/**
 * Unwrap every semantic wrapper under root (cleanup helper).
 * Returns the number of wrappers removed.
 */
export function clearSemanticSpans(root: Element): number {
	const wrappers = Array.from(root.querySelectorAll(`[${ESDS_SEMANTIC_ATTR}="1"]`));
	let removed = 0;
	for (const wrapper of wrappers) {
		const parent = wrapper.parentElement;
		if (!parent) continue;
		while (wrapper.firstChild) {
			parent.insertBefore(wrapper.firstChild, wrapper);
		}
		parent.removeChild(wrapper);
		parent.normalize();
		removed += 1;
	}
	return removed;
}
