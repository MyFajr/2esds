/**
 * Reading View adapter (Stage 4.6, ADR-004).
 *
 * Registers a Markdown post-processor that decorates inline bracketed
 * semantic spans and applies StyleSession styles to the preview root.
 * Session-scoped semantic colours also apply to elements that already carry
 * Stage-2 class names.
 */

import type { MarkdownPostProcessorContext, Plugin } from "obsidian";
import type { StyleSession } from "../../../core/visualization/apply";
import { ESDS_ROOT_CLASS } from "../../../core/visualization/stylesheet";
import {
	applyScopedStylesheet,
	clearScopedStyles,
	type DocumentLike,
	type StyleHostElement,
} from "../styles/style-injector";
import { decorateSemanticSpans } from "./semantic-dom";

export interface ReadingViewAdapterOptions {
	readonly document: DocumentLike;
}

export function applyReadingViewSession(
	root: StyleHostElement,
	session: StyleSession,
	options: ReadingViewAdapterOptions,
): void {
	applyScopedStylesheet(root, options.document, session.stylesheet, session.ownedVariables);
}

export function clearReadingViewSession(root: StyleHostElement): void {
	clearScopedStyles(root);
}

/** Re-apply a session to the currently active Reading View after a session change.
 * Markdown post-processors do not rerun merely because a Palette/Background was
 * applied, so relying on the next render leaves already-open notes unstyled.
 * The caller must pass the active leaf container to prevent cross-note leakage.
 */
export function refreshReadingViewSession(
	container: ParentNode,
	session: StyleSession | null,
	document: DocumentLike,
): void {
	const sections = container.querySelectorAll(".markdown-preview-view .markdown-preview-section");
	const roots =
		sections.length > 0
			? sections
			: container.querySelectorAll(".markdown-preview-view");
	roots.forEach((node) => {
		if (!node.instanceOf(HTMLElement)) return;
		if (session) {
			applyReadingViewSession(node as unknown as StyleHostElement, session, { document });
		} else {
			clearReadingViewSession(node as unknown as StyleHostElement);
		}
	});
}

/**
 * Resolve the preferred root for note-scoped styling inside a post-processor call.
 * Prefers section container closest to the preview; falls back to el itself.
 * Documented in docs/phase-4/background-scope-spike.md.
 */
export function resolveReadingViewStyleRoot(el: HTMLElement): HTMLElement {
	const section = el.closest(".markdown-preview-section");
	if (section?.instanceOf(HTMLElement)) return section;
	const preview = el.closest(".markdown-preview-view");
	if (preview?.instanceOf(HTMLElement)) return preview;
	return el;
}

export type SessionProvider = () => StyleSession | null;

/**
 * Register Reading View post-processor on the plugin.
 * Decorates inline bracketed semantic spans (ADR-004) and applies the current
 * session styles to the resolved root.
 */
export function registerReadingViewProcessor(plugin: Plugin, getSession: SessionProvider): void {
	plugin.registerMarkdownPostProcessor((el: HTMLElement, _ctx: MarkdownPostProcessorContext) => {
		decorateSemanticSpans(el, el.ownerDocument);
		const session = getSession();
		if (!session) {
			return;
		}
		const root = resolveReadingViewStyleRoot(el);
		applyReadingViewSession(root as unknown as StyleHostElement, session, {
			document: el.ownerDocument,
		});
	});
}

/** Clear all currently marked ESDS roots under a document/workspace container. */
export function clearAllEsdsRoots(container: ParentNode): void {
	const nodes = container.querySelectorAll(`.${ESDS_ROOT_CLASS}[data-esds-owned="1"]`);
	nodes.forEach((node) => {
		if (node.instanceOf(HTMLElement)) {
			clearReadingViewSession(node as unknown as StyleHostElement);
		}
	});
}
