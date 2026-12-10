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

import { parseColorToRgba, serializeRgbTriplet } from "../palette/color";
import type { SemanticClassId } from "../semantic-classes/ids";
import { resolveCalloutColorHostFormat, type CalloutColorHostDecision } from "./callout-color";
import type { SemanticStyleEntry } from "./types";
import { parseCalloutContract } from "./callout-contract";
import { renderCalloutCss } from "./callout-render";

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
	/**
	 * Host Obsidian apiVersion (official public export). Drives the
	 * version-adaptive --callout-color serialization (ADR-012). When absent,
	 * the legacy triplet fallback is emitted as explicitly unproven.
	 */
	readonly hostApiVersion?: string | null;
}

function colorFromCalloutToken(
	callouts: Readonly<Record<string, unknown>> | undefined,
	family: CalloutFamily,
): string | null {
	if (!callouts) return null;
	const entry = callouts[family];
	if (typeof entry === "string") return entry;
	if (entry && typeof entry === "object" && !Array.isArray(entry)) {
		const color = (entry as Record<string, unknown>)["color"];
		if (typeof color === "string") return color;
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
			if (entry?.color && parseColorToRgba(entry.color)) return entry.color;
		}
		return null;
	}
	const roleId = FAMILY_ROLE_FALLBACK[family];
	const entry = styles[roleId];
	if (entry?.color && parseColorToRgba(entry.color)) return entry.color;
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
	const color =
		colorFromCalloutToken(input.callouts, family) ??
		colorFromSemanticRoles(input.semanticStyles, family);
	if (color === null) return null;
	const rgb = parseColorToRgba(color);
	if (!rgb) return null;
	return serializeRgbTriplet(rgb);
}

/**
 * Resolve the canonical RGBA base colour for a family, honouring alpha.
 * Returns null when no palette colour parses under the allowed formats.
 */
export function resolveCalloutFamilyColor(
	family: CalloutFamily,
	input: CalloutStyleInput = {},
): {
	readonly rgba: { r: number; g: number; b: number; a: number };
	readonly source: string;
} | null {
	const raw =
		colorFromCalloutToken(input.callouts, family) ??
		colorFromSemanticRoles(input.semanticStyles, family);
	if (raw === null) return null;
	const rgba = parseColorToRgba(raw);
	if (!rgba) return null;
	return {
		rgba,
		source: colorFromCalloutToken(input.callouts, family) !== null ? "callouts" : "roles",
	};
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
	const { contract } = parseCalloutContract(input.callouts);
	return renderCalloutCss(scopeSelector, {
		contract,
		...(input.semanticStyles === undefined ? {} : { semanticStyles: input.semanticStyles }),
		hostDecision: resolveCalloutColorHostFormat(input.hostApiVersion),
	});
}

/** True when a data-callout value (case-insensitive) is styled by 2ESDS. */
export function isSupportedCalloutType(type: string): boolean {
	return Object.prototype.hasOwnProperty.call(CALLOUT_ALIAS_TO_FAMILY, type.toLowerCase());
}

/** Expose the resolved host decision for diagnostics and tests (ADR-012). */
export function resolveCalloutHostDecision(
	hostApiVersion: string | null | undefined,
): CalloutColorHostDecision {
	return resolveCalloutColorHostFormat(hostApiVersion);
}
