/**
 * Standard Obsidian Callout styling for 2ESDS (TZ §11, Callout v1.2).
 *
 * Exactly 12 visual families. failure/fail/missing map to danger tokens
 * without rewriting Markdown. All rules are scoped under the provided
 * selector (default .esds-root). No global Obsidian theme leakage.
 */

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

/**
 * Fixed neon-friendly accent colors (RGB triplets for --callout-color).
 * Independent of Obsidian light/dark theme.
 */
const FAMILY_RGB: Readonly<Record<CalloutFamily, string>> = {
	note: "100, 149, 237", // cornflower
	info: "0, 180, 255",
	tip: "0, 220, 180",
	warning: "255, 180, 40",
	danger: "255, 70, 90",
	success: "40, 210, 120",
	question: "160, 120, 255",
	example: "0, 200, 220",
	quote: "150, 160, 180",
	abstract: "90, 140, 220",
	bug: "255, 100, 60",
	todo: "80, 170, 255",
};

/**
 * Build scoped Callout CSS for the 12 families + all documented aliases.
 * Uses Obsidian --callout-color (comma-separated RGB) which is the
 * documented contract from Obsidian 1.13+. For older hosts the browser
 * may ignore the variable; visual degradation is acceptable per minAppVersion.
 */
export function buildCalloutStyles(scopeSelector: string = ".esds-root"): string {
	const rules: string[] = [];

	// Group aliases by target family for compact selectors.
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
		const rgb = FAMILY_RGB[family];
		rules.push(
			`${selectors}{--callout-color:${rgb};border:1px solid rgba(${rgb},0.45);border-radius:0.5rem;background:rgba(${rgb},0.08);}`,
		);
		rules.push(
			`${selectors} .callout-title{color:rgb(${rgb});font-weight:600;}`,
		);
		rules.push(
			`${selectors} .callout-content{color:inherit;}`,
		);
	}

	return rules.join("");
}

/** True when an unknown data-callout value must not be restyled by 2ESDS. */
export function isSupportedCalloutType(type: string): boolean {
	return Object.prototype.hasOwnProperty.call(CALLOUT_ALIAS_TO_FAMILY, type);
}
