/**
 * Standard Obsidian Callout styling for 2ESDS (TZ §11, Callout v1.2).
 *
 * Exactly 12 visual families. failure/fail/missing map to danger tokens
 * without rewriting Markdown. All rules are scoped under the provided
 * selector (default .esds-root). No global Obsidian theme leakage.
 *
 * Colours come from the active palette (callout tokens or semantic roles),
 * never from a hard-coded neon table in the universal core.
 */

import type { SemanticClassId } from "../semantic-classes/ids";
import type { SemanticStyleEntry } from "./types";

export const CALLOUT_FAMILIES = [
	"note",
	"info",
	"tip",
	"warning",
	"danger",
	"success",
	"question",
	"example",
	"quote",
	"abstract",
	"bug",
	"todo",
] as const;

export type CalloutFamily = (typeof CALLOUT_FAMILIES)[number];

/** Markdown type / alias → palette family (failure → danger is mandatory). */
export const CALLOUT_ALIAS_TO_FAMILY: Readonly<Record<string, CalloutFamily>> = {
	note: "note",
	info: "info",
	tip: "tip",
	hint: "tip",
	important: "tip",
	warning: "warning",
	caution: "warning",
	attention: "warning",
	danger: "danger",
	error: "danger",
	failure: "danger",
	fail: "danger",
	missing: "danger",
	success: "success",
	check: "success",
	done: "success",
	question: "question",
	help: "question",
	faq: "question",
	example: "example",
	quote: "quote",
	cite: "quote",
	abstract: "abstract",
	summary: "abstract",
	tldr: "abstract",
	bug: "bug",
	todo: "todo",
};

/** Semantic roles used when palette.callouts does not supply a family colour. */
const FAMILY_ROLE_FALLBACK: Readonly<Record<CalloutFamily, SemanticClassId>> = {
	note: "st-no",
	info: "st-im",
	tip: "st-im",
	warning: "st-wa",
	danger: "st-da",
	success: "st-su",
	question: "st-qu",
	example: "st-ex",
	quote: "st-qt",
	abstract: "st-su",
	bug: "st-da",
	todo: "st-td",
};

// tip has no dedicated ID in the 30; use st-im (important) then st-no
const TIP_FALLBACKS: readonly SemanticClassId[] = ["st-im", "st-no", "st-ac"];

export interface CalloutStyleInput {
	/** Optional palette.callouts tree (family → { color?: string } | string). */
	readonly callouts?: Readonly<Record<string, unknown>>;
	/** Resolved semantic styles from the active palette plan. */
	readonly semanticStyles?: Readonly<Partial<Record<SemanticClassId, SemanticStyleEntry>>>;
}

function parseToRgbTriplet(value: string): string | null {
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
	if (hex?.[1]) {
		const raw = hex[1];
		if (raw.length === 3) {
			const r = parseInt(raw[0]! + raw[0]!, 16);
			const g = parseInt(raw[1]! + raw[1]!, 16);
			const b = parseInt(raw[2]! + raw[2]!, 16);
			return `${r}, ${g}, ${b}`;
		}
		return `${parseInt(raw.slice(0, 2), 16)}, ${parseInt(raw.slice(2, 4), 16)}, ${parseInt(raw.slice(4, 6), 16)}`;
	}
	const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(value);
	if (rgb) return `${Number(rgb[1])}, ${Number(rgb[2])}, ${Number(rgb[3])}`;
	// already a triplet
	if (/^\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}$/.test(value.trim())) return value.trim();
	return null;
}

function colorFromCalloutToken(
	callouts: Readonly<Record<string, unknown>> | undefined,
	family: CalloutFamily,
): string | null {
	if (!callouts) return null;
	const entry = callouts[family];
	if (typeof entry === "string") return parseToRgbTriplet(entry);
	if (entry && typeof entry === "object" && !Array.isArray(entry)) {
		const color = (entry as Record<string, unknown>)["color"];
		if (typeof color === "string") return parseToRgbTriplet(color);
	}
	return null;
}

function colorFromSemanticRoles(
	styles: CalloutStyleInput["semanticStyles"],
	family: CalloutFamily,
): string | null {
	if (!styles) return null;
	if (family === "tip") {
		for (const id of TIP_FALLBACKS) {
			const entry = styles[id];
			if (entry?.color) {
				const rgb = parseToRgbTriplet(entry.color);
				if (rgb) return rgb;
			}
		}
		return null;
	}
	const roleId = FAMILY_ROLE_FALLBACK[family];
	const entry = styles[roleId];
	if (entry?.color) return parseToRgbTriplet(entry.color);
	return null;
}

/**
 * Resolve RGB triplet for a callout family from palette tokens, else roles.
 * Returns null when no palette colour is available (caller may skip accent).
 */
export function resolveCalloutFamilyRgb(
	family: CalloutFamily,
	input: CalloutStyleInput = {},
): string | null {
	return (
		colorFromCalloutToken(input.callouts, family) ??
		colorFromSemanticRoles(input.semanticStyles, family)
	);
}

/**
 * Build scoped Callout CSS for the 12 families + documented aliases.
 * Uses palette-derived RGB when available; otherwise emits structural rules
 * without injecting a hard-coded accent table from the core.
 */
export function buildCalloutStyles(
	scopeSelector: string = ".esds-root",
	input: CalloutStyleInput = {},
): string {
	const rules: string[] = [];

	const byFamily = new Map<CalloutFamily, string[]>();
	for (const [alias, family] of Object.entries(CALLOUT_ALIAS_TO_FAMILY)) {
		const list = byFamily.get(family) ?? [];
		list.push(alias);
		byFamily.set(family, list);
	}

	for (const family of CALLOUT_FAMILIES) {
		const aliases = byFamily.get(family) ?? [family];
		const selectors = aliases
			.map((a) => `${scopeSelector} .callout[data-callout="${a}"]`)
			.join(",");
		const rgb = resolveCalloutFamilyRgb(family, input);
		if (rgb) {
			// Obsidian 1.x uses --callout-color as comma-separated RGB for rgb(var(--callout-color)).
			// Also set explicit color/border so hosts that ignore the variable still show accents.
			rules.push(
				`${selectors}{` +
					`--callout-color:${rgb};` +
					`border:1px solid rgba(${rgb},0.45);` +
					`border-radius:0.5rem;` +
					`background:rgba(${rgb},0.08);` +
					`}`,
			);
			rules.push(`${selectors} .callout-title{color:rgb(${rgb});font-weight:600;}`);
			rules.push(`${selectors} .callout-title .callout-icon{color:rgb(${rgb});}`);
		} else {
			// Structural isolation only — no invented palette colours
			rules.push(`${selectors}{border-radius:0.5rem;}`);
			rules.push(`${selectors} .callout-title{font-weight:600;}`);
		}
		rules.push(`${selectors} .callout-content{color:inherit;}`);
	}

	// Shared geometry (Callout v1.2 structural defaults — no invented palette)
	rules.push(`${scopeSelector} .callout{padding:0.75rem 1rem;margin:0.5rem 0;}`);
	rules.push(
		`${scopeSelector} .callout .callout-title{display:flex;align-items:center;gap:0.4rem;margin-bottom:0.35rem;}`,
	);
	rules.push(`${scopeSelector} .callout .callout-content{margin:0;}`);
	rules.push(`${scopeSelector} .callout .callout-content > :first-child{margin-top:0;}`);
	rules.push(`${scopeSelector} .callout .callout-content > :last-child{margin-bottom:0;}`);
	rules.push(`${scopeSelector} .callout .callout{margin-top:0.5rem;}`);
	rules.push(`${scopeSelector} .callout.is-collapsed .callout-content{display:none;}`);
	return rules.join("");
}

/** True when an unknown data-callout value must not be restyled by 2ESDS. */
export function isSupportedCalloutType(type: string): boolean {
	return Object.prototype.hasOwnProperty.call(CALLOUT_ALIAS_TO_FAMILY, type);
}
