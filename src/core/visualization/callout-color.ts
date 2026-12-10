/**
 * Version-adaptive host serialization for --callout-color (P0-B, ADR-012).
 *
 * Obsidian 1.13.0 (Desktop, 2026-05-28 changelog) changed --callout-color from
 * a comma-separated RGB triplet (consumed as rgb(var(--callout-color))) to a
 * full CSS color value. The plugin still supports minAppVersion 1.5.0, so the
 * emitted format is chosen from the documented public apiVersion (official
 * obsidian.d.ts), never from undocumented internals.
 *
 * Unknown / missing / invalid versions are handled explicitly and safely:
 * the legacy triplet is emitted together with explicit accent properties and
 * a diagnostic; an unknown version never counts as a proven PASS.
 */

import type { RgbColor, RgbaColor } from "../palette/color";
import { serializeCssColor, serializeRgbTriplet } from "../palette/color";

/** Host release cycle that switched --callout-color to full CSS colors. */
export const CALLOUT_COLOR_CSS_MIN_HOST_VERSION = "1.13.0";

export interface SemverParts {
	readonly major: number;
	readonly minor: number;
	readonly patch: number;
}

/**
 * Strict numeric semver parse ("major.minor.patch"). Prerelease/build
 * metadata, missing components or non-numeric input are rejected: the caller
 * must treat them as an unknown host contract.
 */
export function parseHostSemver(version: string | null | undefined): SemverParts | null {
	if (typeof version !== "string") return null;
	const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(version.trim());
	if (!m) return null;
	const major = Number(m[1]);
	const minor = Number(m[2]);
	const patch = Number(m[3]);
	if (!Number.isFinite(major) || !Number.isFinite(minor) || !Number.isFinite(patch)) {
		return null;
	}
	return { major, minor, patch };
}

function compareSemver(a: SemverParts, b: SemverParts): number {
	if (a.major !== b.major) return a.major - b.major;
	if (a.minor !== b.minor) return a.minor - b.minor;
	return a.patch - b.patch;
}

export type CalloutColorHostFormat = "triplet" | "css-color";

export interface CalloutColorHostDecision {
	readonly format: CalloutColorHostFormat;
	readonly proven: boolean;
	readonly diagnostic?: {
		readonly code: "HOST_API_VERSION_UNKNOWN";
		readonly severity: "warning";
		readonly message: string;
	};
}

/**
 * Resolve the serialization format for --callout-color.
 *
 * - >= 1.13.0 (documented breaking change): full CSS color value.
 * - < 1.13.0: legacy RGB triplet.
 * - missing / unparseable / prerelease: legacy triplet as the least-bad
 *   default, explicitly unproven, with a warning diagnostic.
 */
export function resolveCalloutColorHostFormat(
	hostApiVersion: string | null | undefined,
): CalloutColorHostDecision {
	const parts = parseHostSemver(hostApiVersion);
	if (parts === null) {
		return {
			format: "triplet",
			proven: false,
			diagnostic: {
				code: "HOST_API_VERSION_UNKNOWN",
				severity: "warning",
				message:
					"Obsidian apiVersion is missing or not parseable as strict semver; " +
					"emitting legacy RGB triplet with explicit accent properties. " +
					"Host callout color contract is unproven for this runtime.",
			},
		};
	}
	const threshold = parseHostSemver(CALLOUT_COLOR_CSS_MIN_HOST_VERSION);
	if (threshold === null) {
		throw new Error("CALLOUT_COLOR_CSS_MIN_HOST_VERSION must be strict semver");
	}
	if (compareSemver(parts, threshold) >= 0) {
		return { format: "css-color", proven: true };
	}
	return { format: "triplet", proven: true };
}

/**
 * Serialize one callout family base colour for the resolved host format.
 * Alpha is never lost: it is carried by the full CSS color form and by
 * separately validated surface tokens, never folded into the triplet.
 */
export function serializeCalloutColorForHost(
	color: RgbaColor,
	decision: CalloutColorHostDecision,
): string {
	if (decision.format === "css-color") {
		return serializeCssColor(color);
	}
	const opaque: RgbColor = { r: color.r, g: color.g, b: color.b };
	return serializeRgbTriplet(opaque);
}
