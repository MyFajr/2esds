/**
 * Canonical sRGB/RGBA colour model (P0-C/P0-E foundation).
 *
 * Colours are never stored as host-specific CSS strings: they are parsed from
 * the allowed Palette Schema v2 formats into a strict numeric model and
 * serialized only at the CSS boundary by property-specific emitters.
 *
 * Allowed input formats (Palette Schema v2 §3):
 * - #RGB / #RRGGBB / #RRGGBBAA
 * - rgb(r, g, b) / rgba(r, g, b, a) with 0–255 channels and alpha in [0, 1]
 *
 * Token references ($token.path) are resolved by the palette-local resolver
 * before this parser; they are not colours themselves.
 */

export interface RgbColor {
	readonly r: number;
	readonly g: number;
	readonly b: number;
}

export interface RgbaColor extends RgbColor {
	/** Alpha in [0, 1]. */
	readonly a: number;
}

const HEX3_RE = /^#([0-9a-fA-F]{3})$/;
const HEX6_RE = /^#([0-9a-fA-F]{6})$/;
const HEX8_RE = /^#([0-9a-fA-F]{8})$/;
const RGB_RE = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i;
const RGBA_RE = /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0|1|0?\.\d+)\s*\)$/i;

function hexByte(h: string): number {
	return parseInt(h, 16);
}

/**
 * Parse one allowed colour string into the canonical RGBA model.
 * Missing alpha means fully opaque (a === 1).
 * Returns null for anything outside the allowed grammar (no guessing).
 */
export function parseColorToRgba(input: string): RgbaColor | null {
	const raw = input.trim();
	const m3 = HEX3_RE.exec(raw);
	if (m3?.[1]) {
		const h = m3[1];
		return {
			r: hexByte(h.charAt(0) + h.charAt(0)),
			g: hexByte(h.charAt(1) + h.charAt(1)),
			b: hexByte(h.charAt(2) + h.charAt(2)),
			a: 1,
		};
	}
	const m6 = HEX6_RE.exec(raw);
	if (m6?.[1]) {
		const h = m6[1];
		return {
			r: hexByte(h.slice(0, 2)),
			g: hexByte(h.slice(2, 4)),
			b: hexByte(h.slice(4, 6)),
			a: 1,
		};
	}
	const m8 = HEX8_RE.exec(raw);
	if (m8?.[1]) {
		const h = m8[1];
		return {
			r: hexByte(h.slice(0, 2)),
			g: hexByte(h.slice(2, 4)),
			b: hexByte(h.slice(4, 6)),
			a: hexByte(h.slice(6, 8)) / 255,
		};
	}
	const mrgb = RGB_RE.exec(raw);
	if (mrgb) {
		const r = Number(mrgb[1]);
		const g = Number(mrgb[2]);
		const b = Number(mrgb[3]);
		if (r > 255 || g > 255 || b > 255) return null;
		return { r, g, b, a: 1 };
	}
	const mrgba = RGBA_RE.exec(raw);
	if (mrgba) {
		const r = Number(mrgba[1]);
		const g = Number(mrgba[2]);
		const b = Number(mrgba[3]);
		if (r > 255 || g > 255 || b > 255) return null;
		return { r, g, b, a: Number(mrgba[4]) };
	}
	return null;
}

/**
 * Legacy Obsidian host format (< 1.13.0): comma-separated RGB triplet
 * consumed as rgb(var(--callout-color)).
 */
export function serializeRgbTriplet(color: RgbColor): string {
	return `${color.r}, ${color.g}, ${color.b}`;
}

/**
 * Full CSS color value (Obsidian >= 1.13.0 contract for --callout-color).
 * Alpha 1 serializes as rgb(); otherwise rgba() with explicit alpha.
 */
export function serializeCssColor(color: RgbaColor): string {
	if (color.a >= 1) {
		return `rgb(${color.r}, ${color.g}, ${color.b})`;
	}
	const a = Number(color.a.toFixed(4));
	return `rgba(${color.r}, ${color.g}, ${color.b}, ${a})`;
}

/** Alias of serializeRgbTriplet for explicit host-format call sites. */
export function serializeTripletForLegacyHost(color: RgbColor): string {
	return serializeRgbTriplet(color);
}

/**
 * Straight-alpha compositing of a foreground colour over an opaque
 * background in sRGB (WCAG contrast operates on composited sRGB values).
 * Returns null when the background itself is not opaque (cannot composite).
 */
export function compositeOver(foreground: RgbaColor, background: RgbColor): RgbColor | null {
	if (foreground.a >= 1) {
		return { r: foreground.r, g: foreground.g, b: foreground.b };
	}
	return {
		r: Math.round(foreground.r * foreground.a + background.r * (1 - foreground.a)),
		g: Math.round(foreground.g * foreground.a + background.g * (1 - foreground.a)),
		b: Math.round(foreground.b * foreground.a + background.b * (1 - foreground.a)),
	};
}

/** sRGB channel 0–255 → linear (WCAG definition). */
export function linearizeChannel(channel: number): number {
	const c = channel / 255;
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance from the canonical model. */
export function relativeLuminanceOf(color: RgbColor): number {
	return (
		0.2126 * linearizeChannel(color.r) +
		0.7152 * linearizeChannel(color.g) +
		0.0722 * linearizeChannel(color.b)
	);
}

/** WCAG contrast ratio between two opaque composited colours. */
export function contrastRatioOf(a: RgbColor, b: RgbColor): number {
	const la = relativeLuminanceOf(a);
	const lb = relativeLuminanceOf(b);
	const lighter = Math.max(la, lb);
	const darker = Math.min(la, lb);
	return (lighter + 0.05) / (darker + 0.05);
}
