/**
 * Built-in Lucide icon allowlist for Callout v1.2 icon replacement (ADR-013).
 *
 * Palette data may only reference built-in Lucide icon IDs; HTML/SVG payloads
 * are never accepted from data. The allowlist is a fixed set of icon IDs that
 * ship with Obsidian (lucide library) and are referenced by native callout
 * types, so replacements render without external assets.
 */

const CALLOUT_LUCIDE_IDS = [
	"pencil",
	"info",
	"flame",
	"alert-triangle",
	"zap",
	"check-circle",
	"check-circle-2",
	"help-circle",
	"list-checks",
	"quote",
	"list",
	"bug",
	"square",
	"x-circle",
	"alert-circle",
	"bookmark",
	"terminal",
	"file-text",
	"lightbulb",
	"star",
	"heart",
	"thumbs-up",
	"message-square",
	"calendar",
	"clock",
	"tag",
	"archive",
	"target",
	"trending-up",
	"copy",
	"minus",
	"plus",
	"search",
	"settings",
	"save",
	"trash-2",
	"undo-2",
	"redo-2",
] as const;

export type CalloutLucideId = (typeof CALLOUT_LUCIDE_IDS)[number];

const LUCIDE_ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const ALLOWED = new Set<string>(CALLOUT_LUCIDE_IDS);

/** True when the value is a built-in Lucide icon ID usable as --callout-icon. */
export function isSupportedLucideIconId(value: string): boolean {
	if (!LUCIDE_ID_RE.test(value)) return false;
	return ALLOWED.has(value);
}

/** Expose the allowlist for evidence and tests. */
export function calloutLucideIdAllowlist(): readonly string[] {
	return CALLOUT_LUCIDE_IDS;
}
