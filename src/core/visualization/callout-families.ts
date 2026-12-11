/**
 * Canonical Obsidian Callout families and Markdown aliases.
 *
 * This is a leaf contract module shared by the parser, renderer, styles and
 * preview. Keep it independent of those modules to prevent import cycles.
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
