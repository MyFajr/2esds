/**
 * Live Preview adapter (Stage 4.7, ADR-004).
 *
 * - Applies palette/background CSS variables to the editor scroll DOM when found.
 * - Provides CM6 mark decorations for inline bracketed semantic spans.
 */

import type { Extension } from "@codemirror/state";
import type { Plugin, WorkspaceLeaf } from "obsidian";
import type { StyleSession } from "../../../core/visualization/apply";
import type { AdapterCapabilities } from "../../../core/visualization/types";
import {
	applyScopedStylesheet,
	clearScopedStyles,
	type DocumentLike,
	type StyleHostElement,
} from "../styles/style-injector";
import { createSemanticDecorationExtension } from "./semantic-decoration";

export function livePreviewCapabilities(): AdapterCapabilities {
	return {
		kind: "live-preview",
		effectProviders: ["esds.core"],
		maxBackgroundLayers: 6,
		cssVariables: true,
	};
}

export function applyLivePreviewSession(
	editorRoot: StyleHostElement,
	session: StyleSession,
	doc: DocumentLike,
): void {
	applyScopedStylesheet(editorRoot, doc, session.stylesheet, session.ownedVariables);
}

export function clearLivePreviewSession(editorRoot: StyleHostElement): void {
	clearScopedStyles(editorRoot);
}

/**
 * CM6 extension factory (ADR-004): semantic mark decorations for inline
 * bracketed spans, viewport-bounded, code-excluded, text-preserving.
 */
export function createLivePreviewExtensions(): readonly Extension[] {
	return [createSemanticDecorationExtension()];
}

/**
 * Best-effort resolve of the Live Preview content root from a leaf.
 */
export function resolveLivePreviewRoot(leaf: WorkspaceLeaf | null): HTMLElement | null {
	if (!leaf) return null;
	const view = leaf.view as {
		containerEl?: HTMLElement;
		contentEl?: HTMLElement;
		editor?: { cm?: { dom?: HTMLElement } };
	};
	const cmDom = view.editor?.cm?.dom;
	if (cmDom?.instanceOf(HTMLElement)) {
		const scroller = cmDom.closest(".cm-editor") ?? cmDom;
		if (scroller.instanceOf(HTMLElement)) return scroller;
	}
	if (view.contentEl?.instanceOf(HTMLElement)) return view.contentEl;
	if (view.containerEl?.instanceOf(HTMLElement)) return view.containerEl;
	return null;
}

export type SessionProvider = () => StyleSession | null;

/**
 * Register workspace listener to re-apply styles when the active leaf changes.
 * Returns the re-apply routine so callers can refresh surfaces after the
 * session state changes programmatically (note assignment restore/clear).
 */
export function registerLivePreviewLeafHandler(
	plugin: Plugin,
	getSession: SessionProvider,
): { applyActive: () => void } {
	let active = true;
	plugin.register(() => {
		active = false;
	});

	const applyActive = (): void => {
		if (!active) return;
		const session = getSession();
		const leaf = plugin.app.workspace.getMostRecentLeaf();
		const root = resolveLivePreviewRoot(leaf);
		if (!root) return;
		if (!session) {
			clearLivePreviewSession(root as unknown as StyleHostElement);
			return;
		}
		applyLivePreviewSession(root as unknown as StyleHostElement, session, root.ownerDocument);
	};

	plugin.registerEvent(plugin.app.workspace.on("active-leaf-change", applyActive));
	plugin.app.workspace.onLayoutReady(() => {
		applyActive();
	});
	return { applyActive };
}
