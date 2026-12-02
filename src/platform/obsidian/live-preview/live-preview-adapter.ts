/**
 * Live Preview adapter scaffold (Stage 4.7).
 *
 * Full CodeMirror 6 decorations for semantic spans require an ACCEPTED
 * markup contract (ADR-002). Until then this module only exposes:
 * - capability reporting
 * - a placeholder extension factory that does not scan the document
 * - cleanup hook
 *
 * Palette/background CSS variables for the editor scroll DOM can be applied
 * via the shared style injector when the host provides the editor root element.
 */

import type { StyleSession } from "../../../core/visualization/apply";
import type { AdapterCapabilities } from "../../../core/visualization/types";
import {
	applyScopedStylesheet,
	clearScopedStyles,
	type DocumentLike,
	type StyleHostElement,
} from "../styles/style-injector";

export function livePreviewCapabilities(): AdapterCapabilities {
	return {
		kind: "live-preview",
		effectProviders: ["esds.core"],
		maxBackgroundLayers: 6,
		cssVariables: true,
	};
}

/**
 * Apply session styles to an editor root element (if the host can provide one).
 * Does not register CM6 decorations for semantic markup while ADR-002 is PROPOSED.
 */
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
 * Placeholder CM6 extension factory.
 * Returns an empty extension list until semantic decorations are authorised.
 * Host code may still call applyLivePreviewSession for background/palette vars.
 */
export function createLivePreviewExtensions(_session: StyleSession | null): readonly unknown[] {
	return [];
}
