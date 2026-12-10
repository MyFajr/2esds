/**
 * Safe typed CSS emitter primitives (P0-D).
 *
 * Every CSS-bound field is emitted through a property-specific grammar here.
 * Raw strings from palette data are never interpolated into CSS: values are
 * re-serialized from parsed/validated forms or rejected (dropped) so the
 * stylesheet can only ever contain palette colors, bounded numbers,
 * structured shadows/gradients and constant variable names.
 *
 * Pure: no DOM, no Obsidian.
 */

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const RGBA_RE =
	/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/;

/** CSS custom property names owned by ESDS are `--esds-*` constants. */
export const CSS_VARIABLE_NAME_RE = /^--[A-Za-z0-9-]{2,64}$/;

export function isSafeCssVariableName(name: string): boolean {
	return CSS_VARIABLE_NAME_RE.test(name);
}

/**
 * Palette color grammar: #RGB/#RRGGBB/#RRGGBBAA or rgba()/rgb().
 * Rejects every other form — no url(), no var(), no tokens, no keywords.
 */
export function emitColorValue(value: unknown): string | null {
	if (typeof value !== "string") return null;
	if (value.length > 64) return null;
	if (HEX_RE.test(value)) return value;
	const m = RGBA_RE.exec(value);
	if (!m) return null;
	const r = Number(m[1]);
	const g = Number(m[2]);
	const b = Number(m[3]);
	if (r > 255 || g > 255 || b > 255) return null;
	return value;
}

/**
 * Bounded px length. Non-finite values (NaN, ±Infinity, ±1e999) and
 * out-of-range values are rejected — never clamped into existence.
 */
export function emitPxLength(value: unknown, min: number, max: number): string | null {
	if (typeof value !== "number" || !Number.isFinite(value)) return null;
	if (value < min || value > max) return null;
	return `${value}px`;
}

/** Bounded unitless number (line heights, weights). */
export function emitUnitlessNumber(value: unknown, min: number, max: number): string | null {
	if (typeof value !== "number" || !Number.isFinite(value)) return null;
	if (value < min || value > max) return null;
	return `${value}`;
}

/** Plain font-family names only — same grammar as palette validation. */
const FONT_FAMILY_EMIT_RE = /^[A-Za-z0-9 _,'"-]{1,80}$/;

export function emitFontFamily(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return FONT_FAMILY_EMIT_RE.test(value) ? value : null;
}

/** Palette/plan identifiers (`paletteId`, `backgroundId`) in CSS variables. */
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export function emitIdentifier(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return ID_RE.test(value) ? value : null;
}

/**
 * Structured shadow only: { inset?, offsetX, offsetY, blurPx, spreadPx?, color }.
 * Raw strings are rejected by design.
 */
export interface StructuredShadow {
	readonly inset?: boolean;
	readonly offsetX?: number;
	readonly offsetY?: number;
	readonly blurPx?: number;
	readonly spreadPx?: number;
	readonly color?: string;
}

export function emitStructuredShadow(value: unknown): string | null {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
	const s = value as Record<string, unknown>;
	const parts: string[] = [s["inset"] === true ? "inset" : ""];
	for (const key of ["offsetX", "offsetY", "blurPx", "spreadPx"] as const) {
		if (s[key] === undefined) {
			parts.push(key === "spreadPx" && s["blurPx"] === undefined ? "" : "0px");
			continue;
		}
		const px = emitPxLength(s[key], -500, 500);
		if (px === null) return null;
		parts.push(px);
	}
	const color = s["color"] === undefined ? "rgba(0, 0, 0, 0.35)" : emitColorValue(s["color"]);
	if (color === null) return null;
	parts.push(color);
	return parts.filter((p) => p !== "").join(" ");
}

/** Structured gradient stop. */
export interface StructuredGradientStop {
	readonly color: string;
	readonly positionPct?: number;
}

/**
 * Structured linear gradient only: { angleDeg, stops: [{ color, positionPct? }] }.
 * Raw strings are rejected by design.
 */
export function emitStructuredLinearGradient(value: unknown): string | null {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
	const g = value as Record<string, unknown>;
	const angle = emitUnitlessNumber(g["angleDeg"] ?? 180, -360, 360);
	if (angle === null) return null;
	const stops = g["stops"];
	if (!Array.isArray(stops) || stops.length === 0 || stops.length > 16) return null;
	const rendered: string[] = [];
	for (const stop of stops) {
		if (typeof stop !== "object" || stop === null) return null;
		const s = stop as Record<string, unknown>;
		const color = emitColorValue(s["color"]);
		if (color === null) return null;
		if (s["positionPct"] === undefined) {
			rendered.push(color);
			continue;
		}
		const pos = emitUnitlessNumber(s["positionPct"], 0, 100);
		if (pos === null) return null;
		rendered.push(`${color} ${pos}%`);
	}
	return `linear-gradient(${angle}deg, ${rendered.join(", ")})`;
}

/**
 * Scope selectors come from adapters, but they are still interpolated into
 * selectors — sanitize to a safe charset and fall back to the ESDS root class.
 */
const SCOPE_RE = /^[A-Za-z0-9_.\-#> :[\]()="'^~*$,]{1,200}$/;

export function sanitizeScopeSelector(scope: string | undefined): string {
	if (scope === undefined) return ".esds-root";
	const v = scope.trim();
	if (v.length === 0 || !SCOPE_RE.test(v)) return ".esds-root";
	if (/url\(|expression\(|javascript:/i.test(v)) return ".esds-root";
	return v;
}

/**
 * Final charset gate for any declaration value before it is joined into the
 * stylesheet. Legitimately emitted values (colors, px lengths, gradients,
 * font stacks, blend modes) never contain these characters.
 */
const FORBIDDEN_IN_VALUE = /[;{}@\\<>]|url\(|javascript:|expression\s*\(|@import|data:/i;

export function isSafeDeclarationValue(value: string): boolean {
	if (value.length > 1024) return false;
	return !FORBIDDEN_IN_VALUE.test(value);
}

/** Blend modes accepted for background layers. */
const BLEND_MODES = new Set([
	"normal",
	"multiply",
	"screen",
	"overlay",
	"darken",
	"lighten",
	"color-dodge",
	"color-burn",
	"hard-light",
	"soft-light",
	"difference",
	"exclusion",
	"hue",
	"saturation",
	"color",
	"luminosity",
]);

export function emitBlendMode(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return BLEND_MODES.has(value) ? value : null;
}
