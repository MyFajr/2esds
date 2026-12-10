/**
 * Palette-local token resolver (P0-C).
 *
 * Token references are strings of the form `$path.to.value`, resolved inside
 * the same palette object (first segment = top-level palette key). The
 * resolver is strict and total: cycles and over-deep chains are rejected with
 * diagnostics, unresolved tokens never reach CSS (they are reported and
 * dropped/rejected by the validator).
 */

import type { ValidationIssue } from "./types";

/** Maximum chained token resolutions before refusing (depth cap). */
export const MAX_TOKEN_DEPTH = 8;

const TOKEN_RE = /^\$[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)*$/;

export function isTokenRef(value: unknown): value is string {
	return typeof value === "string" && value.startsWith("$") && TOKEN_RE.test(value);
}

export interface TokenResolution {
	readonly ok: boolean;
	readonly value?: unknown;
	readonly issue?: ValidationIssue;
}

function lookupPath(root: Record<string, unknown>, path: string): unknown {
	const segments = path.slice(1).split(".");
	let current: unknown = root;
	for (const segment of segments) {
		if (typeof current !== "object" || current === null || Array.isArray(current)) {
			return undefined;
		}
		current = (current as Record<string, unknown>)[segment];
	}
	return current;
}

/**
 * Resolve one token reference against the palette root.
 * `chain` carries the refs already being resolved on this path (cycle detection).
 */
export function resolveTokenRef(
	ref: string,
	root: Record<string, unknown>,
	chain: readonly string[] = [],
): TokenResolution {
	if (chain.includes(ref)) {
		return {
			ok: false,
			issue: {
				code: "PALETTE_TOKEN_CYCLE",
				severity: "error",
				path: ref,
				message: `Token reference cycle detected: ${[...chain, ref].join(" -> ")}`,
				safeAction: "reject",
			},
		};
	}
	if (chain.length >= MAX_TOKEN_DEPTH) {
		return {
			ok: false,
			issue: {
				code: "PALETTE_TOKEN_DEPTH",
				severity: "error",
				path: ref,
				message: `Token chain exceeds the maximum depth of ${MAX_TOKEN_DEPTH}.`,
				safeAction: "reject",
			},
		};
	}
	if (!isTokenRef(ref)) {
		return {
			ok: false,
			issue: {
				code: "PALETTE_TOKEN_FORMAT",
				severity: "error",
				path: ref,
				message: "Token references must look like $path.to.value.",
				safeAction: "reject",
			},
		};
	}
	const raw = lookupPath(root, ref);
	if (raw === undefined) {
		return {
			ok: false,
			issue: {
				code: "PALETTE_TOKEN_UNRESOLVED",
				severity: "error",
				path: ref,
				message: `Token reference "${ref}" does not resolve inside this palette.`,
				safeAction: "reject",
			},
		};
	}
	if (typeof raw === "string" && raw.startsWith("$")) {
		return resolveTokenRef(raw, root, [...chain, ref]);
	}
	return { ok: true, value: raw };
}

/**
 * Resolve a validated value: strings that are token refs are resolved
 * recursively (with cycle/depth guards); everything else passes through.
 */
export function resolveValue(
	value: unknown,
	root: Record<string, unknown>,
): { value: unknown; issues: ValidationIssue[]; resolved: boolean } {
	if (typeof value === "string" && value.startsWith("$")) {
		const result = resolveTokenRef(value, root);
		if (result.ok) {
			return { value: result.value, issues: [], resolved: true };
		}
		return { value: undefined, issues: result.issue ? [result.issue] : [], resolved: false };
	}
	return { value, issues: [], resolved: false };
}
