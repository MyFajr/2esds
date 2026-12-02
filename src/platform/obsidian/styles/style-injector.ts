/**
 * DOM style injector for ESDS scoped styles (platform layer).
 * Only touches elements previously marked as ESDS-owned.
 * Safe to unit-test against minimal Element-like mocks.
 */

import { ESDS_ROOT_CLASS } from "../../../core/visualization/stylesheet";

export const ESDS_STYLE_ATTR = "data-esds-style";
export const ESDS_OWNED_ATTR = "data-esds-owned";

/** Minimal surface used by the injector (allows tests without full DOM lib). */
export interface StyleHostElement {
	classList: { add(token: string): void; remove(token: string): void };
	setAttribute(name: string, value: string): void;
	removeAttribute(name: string): void;
	querySelector(selectors: string): StyleHostElement | null;
	appendChild?<T extends StyleHostElement>(child: T): T;
	textContent?: string | null;
	style?: { removeProperty(name: string): void; setProperty?(name: string, value: string): void };
}

export interface DocumentLike {
	createElement(tag: string): StyleHostElement;
}

/**
 * Mark root as ESDS-owned and ensure a single style element holds the stylesheet.
 */
export function applyScopedStylesheet(
	root: StyleHostElement,
	doc: DocumentLike,
	stylesheet: string,
	ownedVariables: readonly string[],
): void {
	root.classList.add(ESDS_ROOT_CLASS);
	root.setAttribute(ESDS_OWNED_ATTR, "1");

	// Apply CSS variables inline on root for higher reliability across themes
	if (root.style?.setProperty) {
		// Variables are inside the stylesheet rule; inline optional.
	}

	let styleEl = root.querySelector(`style[${ESDS_STYLE_ATTR}="1"]`);
	if (!styleEl && root.appendChild) {
		styleEl = doc.createElement("style");
		styleEl.setAttribute(ESDS_STYLE_ATTR, "1");
		root.appendChild(styleEl);
	}
	if (styleEl) {
		styleEl.textContent = stylesheet;
	}

	// Track owned variable names for cleanup
	root.setAttribute("data-esds-vars", ownedVariables.join(" "));
}

/**
 * Remove ESDS styles, classes and tracked variables from a root previously owned by ESDS.
 */
export function clearScopedStyles(root: StyleHostElement): void {
	const styleEl = root.querySelector(`style[${ESDS_STYLE_ATTR}="1"]`);
	if (styleEl) {
		styleEl.textContent = "";
	}
	root.classList.remove(ESDS_ROOT_CLASS);
	root.removeAttribute(ESDS_OWNED_ATTR);

	const varList = (root as { getAttribute?(n: string): string | null }).getAttribute?.(
		"data-esds-vars",
	);
	if (varList && root.style) {
		for (const name of varList.split(" ").filter(Boolean)) {
			root.style.removeProperty(name);
		}
	}
	root.removeAttribute("data-esds-vars");
}
