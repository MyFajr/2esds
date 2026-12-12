/**
 * Callout v1.2 preview markup (P0-A / P1-D foundation).
 *
 * Pure deterministic HTML snippets for the Gallery preview of each of the 12
 * families. Each sample exercises the full v1.2 surface: header (icon + title),
 * body, link, nested callout, and a collapsed state sample. Markup is static
 * and escaped-free by construction (only fixed strings + family names from the
 * canonical 12-family list; no palette data is interpolated into attributes).
 */

import { CALLOUT_FAMILIES, type CalloutFamily } from "./callout-families";

const SAMPLE_TITLES: Readonly<Record<CalloutFamily, string>> = {
	note: "Note",
	info: "Info",
	tip: "Tip",
	warning: "Warning",
	danger: "Danger",
	success: "Success",
	question: "Question",
	example: "Example",
	quote: "Quote",
	abstract: "Abstract",
	bug: "Bug",
	todo: "Todo",
};

const SAMPLE_BODIES: Readonly<Record<CalloutFamily, string>> = {
	note: "Neutral annotation with a body and a link.",
	info: "Informational context with a body and a link.",
	tip: "Practical advice with a body and a link.",
	warning: "Cautionary note with a body and a link.",
	danger: "Destructive risk with a body and a link.",
	success: "Completed state with a body and a link.",
	question: "Open question with a body and a link.",
	example: "Worked sample with a body and a link.",
	quote: "Quoted material with a body and a link.",
	abstract: "Summary of a longer note with a body and a link.",
	bug: "Regression report with a body and a link.",
	todo: "Pending work item with a body and a link.",
};

/** Build one deterministic preview sample for a family. */
export function buildCalloutPreview(family: CalloutFamily, scope = "esds-preview"): string {
	const title = SAMPLE_TITLES[family];
	const body = SAMPLE_BODIES[family];
	const child = family === "note" ? "info" : "note";
	return (
		`<div class="${scope}">` +
		`<div class="callout" data-callout="${family}">` +
		`<div class="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">${title}</div></div>` +
		`<div class="callout-content"><p>${body} <a href="https://example.com">link</a></p>` +
		`<div class="callout" data-callout="${child}">` +
		`<div class="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">${SAMPLE_TITLES[child]}</div></div>` +
		`<div class="callout-content"><p>Nested sample body.</p></div>` +
		`</div>` +
		`</div></div>` +
		`<div class="callout is-collapsed" data-callout="${family}">` +
		`<div class="callout-title"><div class="callout-icon"></div><div class="callout-title-inner">${title} (collapsed)</div></div>` +
		`<div class="callout-content"><p>Collapsed content is owned by the host fold.</p></div>` +
		`</div>` +
		`</div>`
	);
}

/** Deterministic previews for every canonical family, in canonical order. */
export function buildCalloutPreviews(
	scope = "esds-preview",
): readonly { family: CalloutFamily; html: string }[] {
	return CALLOUT_FAMILIES.map((family) => ({ family, html: buildCalloutPreview(family, scope) }));
}
