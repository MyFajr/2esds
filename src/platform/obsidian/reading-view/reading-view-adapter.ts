/**
 * Reading View adapter (Stage 4.6).
 *
 * Applies a StyleSession to a Markdown post-processor subtree root.
 * Does NOT parse semantic markup (ADR-002 still PROPOSED).
 * Semantic colours apply when elements already carry Stage-2 class names.
 */

import type { StyleSession } from "../../../core/visualization/apply";
import {
	applyScopedStylesheet,
	clearScopedStyles,
	type DocumentLike,
	type StyleHostElement,
} from "../styles/style-injector";

export interface ReadingViewAdapterOptions {
	readonly document: DocumentLike;
}

/**
 * Apply ESDS styles to a Reading View element root.
 * Idempotent: re-application replaces the stylesheet content.
 */
export function applyReadingViewSession(
	root: StyleHostElement,
	session: StyleSession,
	options: ReadingViewAdapterOptions,
): void {
	applyScopedStylesheet(
		root,
		options.document,
		session.stylesheet,
		session.ownedVariables,
	);
}

/**
 * Clear ESDS styles from a Reading View root.
 */
export function clearReadingViewSession(root: StyleHostElement): void {
	clearScopedStyles(root);
}
