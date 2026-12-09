/**
 * Typed Callout v1.2 style contract (P0-A, ADR-013, Cycle 04).
 *
 * Primary source: owner Callout v1.2 specification (SHA-256
 * 185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc).
 * Conceptual groups in the source (calloutTypes, calloutShape, …) are NOT
 * approved JSON field names; JSON keys below are fixed by ADR-013 and
 * extended in Cycle 04 (titleAlign, bodyLineHeight, density, border sides),
 * and in Cycle 04 F01 with layout and independent horizontal section padding.
 *
 * ADR-011 covers syntax-token highlighting only and does not defer Callout geometry.
 * All values are structured and validated: raw CSS never flows from palette data
 * into the stylesheet (P0-D alignment).
 */

import type { ValidationIssue } from "../palette/types";
import { parseColorToRgba } from "../palette/color";
import { CALLOUT_ALIAS_TO_FAMILY, CALLOUT_FAMILIES, type CalloutFamily } from "./callout-styles";
import { isSupportedLucideIconId } from "./callout-icons";

export type CalloutSurface =
	| { readonly type: "transparent" }
	| { readonly type: "solid"; readonly color: string }
	| { readonly type: "alpha"; readonly color: string; readonly alpha: number }
	| {
			readonly type: "gradient";
			readonly angleDeg: number;
			readonly stops: readonly { readonly color: string; readonly positionPct?: number }[];
			readonly fallback: string;
	  };

/** Independent per-side border properties (logical top/bottom/inline-start/end). */
export interface CalloutBorderSide {
	readonly widthPx?: number;
	readonly style?: "solid" | "dashed" | "dotted" | "double";
	readonly color?: string;
	readonly opacity?: number;
}

export interface CalloutBorder {
	readonly mode?: "none" | "all" | "logical" | "sides";
	readonly widthPx?: number;
	readonly style?: "solid" | "dashed" | "dotted" | "double";
	readonly color?: string;
	readonly opacity?: number;
	readonly start?: boolean | CalloutBorderSide;
	readonly end?: boolean | CalloutBorderSide;
	readonly top?: boolean | CalloutBorderSide;
	readonly bottom?: boolean | CalloutBorderSide;
}

export interface CalloutRadius {
	readonly px?: number;
	readonly topLeftPx?: number;
	readonly topRightPx?: number;
	readonly bottomRightPx?: number;
	readonly bottomLeftPx?: number;
}

export interface CalloutShadow {
	readonly offsetX?: number;
	readonly offsetY?: number;
	readonly blurPx?: number;
	readonly spreadPx?: number;
	readonly color?: string;
	readonly inset?: boolean;
}

export interface CalloutGlow {
	readonly blurPx?: number;
	readonly color?: string;
	readonly opacity?: number;
}

export interface CalloutIconStyle {
	readonly hidden?: boolean;
	readonly color?: string;
	readonly sizePx?: number;
	readonly opacity?: number;
	readonly lucideId?: string;
}

export interface CalloutTypography {
	readonly titleWeight?: number;
	readonly titleSizePx?: number;
	readonly bodySizePx?: number;
	/** Title text alignment (logical). */
	readonly titleAlign?: "start" | "center" | "end";
	/** Body line-height as unitless multiplier (e.g. 1.45). */
	readonly bodyLineHeight?: number;
}

export type CalloutDensity = "compact" | "standard" | "spacious";

export interface CalloutSpacing {
	readonly paddingXPx?: number;
	readonly paddingYPx?: number;
	readonly titleGapPx?: number;
	readonly contentTopGapPx?: number;
	/** Separate header (title row) horizontal and vertical padding. */
	readonly headerPaddingXPx?: number;
	readonly headerPaddingYPx?: number;
	/** Separate content body horizontal and vertical padding. */
	readonly contentPaddingXPx?: number;
	readonly contentPaddingYPx?: number;
	/** External vertical margin of the callout. */
	readonly marginBlockPx?: number;
}

/** Optional max-width and logical alignment; default width remains available. */
export interface CalloutLayout {
	readonly maxWidthPx?: number;
	readonly align?: "start" | "center" | "end";
}

/** Full independent role set: accent, surface, title, body, icon, border, links. */
export interface CalloutFamilyStyle {
	readonly color?: string;
	readonly surface?: CalloutSurface;
	readonly headerSurface?: CalloutSurface;
	readonly contentSurface?: CalloutSurface;
	readonly separatorColor?: string;
	readonly titleColor?: string;
	readonly bodyColor?: string;
	readonly linkColor?: string;
	readonly icon?: CalloutIconStyle;
	readonly border?: CalloutBorder;
	readonly radius?: CalloutRadius;
	readonly shadow?: CalloutShadow;
	readonly glow?: CalloutGlow;
	readonly typography?: CalloutTypography;
	readonly spacing?: CalloutSpacing;
	readonly layout?: CalloutLayout;
	readonly density?: CalloutDensity;
}

/** Validated callouts tree: defaults + per-family partial overrides. */
export interface CalloutContract {
	readonly defaults: CalloutFamilyStyle;
	readonly families: Readonly<Partial<Record<CalloutFamily, CalloutFamilyStyle>>>;
}

export const RESERVED_CALLOUT_KEYS = ["defaults", "families"] as const;

/** Mutable builder view of a readonly contract shape. */
type Writable<T> = { -readonly [K in keyof T]: T[K] };

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampInt(v: unknown, min: number, max: number): number | null {
	if (typeof v !== "number" || !Number.isFinite(v) || !Number.isInteger(v)) return null;
	if (v < min || v > max) return null;
	return v;
}

function clampNum(v: unknown, min: number, max: number): number | null {
	if (typeof v !== "number" || !Number.isFinite(v)) return null;
	if (v < min || v > max) return null;
	return v;
}

function parseColorOr(v: unknown, issues: ValidationIssue[], path: string): string | null {
	if (typeof v !== "string" || parseColorToRgba(v) === null) {
		issues.push({
			code: "CALLOUT_INVALID_COLOR",
			severity: "warning",
			path,
			message: "Value must be a palette color (#RGB/#RRGGBB/#RRGGBBAA/rgb()/rgba()).",
			safeAction: "ignore-property",
		});
		return null;
	}
	return v;
}

function parseSurface(v: unknown, issues: ValidationIssue[], path: string): CalloutSurface | null {
	if (!isPlainObject(v)) {
		issues.push({
			code: "CALLOUT_INVALID_SURFACE",
			severity: "warning",
			path,
			message: "Surface must be an object with a known type.",
			safeAction: "ignore-property",
		});
		return null;
	}
	const type = v["type"];
	if (type === "transparent") return { type: "transparent" };
	if (type === "solid") {
		const color = parseColorOr(v["color"], issues, `${path}.color`);
		return color === null ? null : { type: "solid", color };
	}
	if (type === "alpha") {
		const color = parseColorOr(v["color"], issues, `${path}.color`);
		const alpha = clampNum(v["alpha"], 0, 1);
		if (color === null || alpha === null) {
			if (alpha === null && color !== null) {
				issues.push({
					code: "CALLOUT_INVALID_NUMBER",
					severity: "warning",
					path: `${path}.alpha`,
					message: "Alpha must be a number in [0, 1].",
					safeAction: "ignore-property",
				});
			}
			return null;
		}
		return { type: "alpha", color, alpha };
	}
	if (type === "gradient") {
		const angleDeg = clampNum(v["angleDeg"], 0, 360);
		const fallback = parseColorOr(v["fallback"], issues, `${path}.fallback`);
		if (!Array.isArray(v["stops"]) || v["stops"].length < 2) {
			issues.push({
				code: "CALLOUT_INVALID_GRADIENT_STOPS",
				severity: "warning",
				path: `${path}.stops`,
				message: "Gradient requires at least two color stops.",
				safeAction: "ignore-property",
			});
			return null;
		}
		const stops: { color: string; positionPct?: number }[] = [];
		let stopsOk = true;
		v["stops"].forEach((stop, i) => {
			if (!isPlainObject(stop)) {
				stopsOk = false;
				return;
			}
			const color = parseColorOr(stop["color"], issues, `${path}.stops[${i}].color`);
			if (color === null) {
				stopsOk = false;
				return;
			}
			if (stop["positionPct"] === undefined) {
				stops.push({ color });
				return;
			}
			const positionPct = clampNum(stop["positionPct"], 0, 100);
			if (positionPct === null) {
				stopsOk = false;
				return;
			}
			stops.push({ color, positionPct });
		});
		if (angleDeg === null) {
			issues.push({
				code: "CALLOUT_INVALID_NUMBER",
				severity: "warning",
				path: `${path}.angleDeg`,
				message: "Gradient angle must be a number in [0, 360].",
				safeAction: "ignore-property",
			});
			return null;
		}
		if (!stopsOk || fallback === null) return null;
		return { type: "gradient", angleDeg, stops, fallback };
	}
	issues.push({
		code: "CALLOUT_INVALID_SURFACE",
		severity: "warning",
		path,
		message: "Surface type must be transparent, solid, alpha or gradient.",
		safeAction: "ignore-property",
	});
	return null;
}

const BORDER_MODES = ["none", "all", "logical", "sides"] as const;
const BORDER_STYLES = ["solid", "dashed", "dotted", "double"] as const;

function parseOneOf<T extends readonly string[]>(
	v: unknown,
	allowed: T,
	issues: ValidationIssue[],
	path: string,
	code: string,
): (typeof allowed)[number] | null {
	if (typeof v !== "string" || !allowed.includes(v)) {
		issues.push({
			code,
			severity: "warning",
			path,
			message: `Value must be one of: ${allowed.join(", ")}.`,
			safeAction: "ignore-property",
		});
		return null;
	}
	return v;
}

function parseCalloutStyle(
	raw: unknown,
	issues: ValidationIssue[],
	path: string,
): CalloutFamilyStyle | null {
	if (!isPlainObject(raw)) {
		issues.push({
			code: "CALLOUT_INVALID_STYLE",
			severity: "warning",
			path,
			message: "Callout style must be an object.",
			safeAction: "ignore-property",
		});
		return null;
	}
	const style: Writable<CalloutFamilyStyle> = {};
	let any = false;

	const color =
		raw["color"] === undefined
			? undefined
			: parseColorOr(raw["color"], issues, `${path}.color`);
	if (color !== undefined && color !== null) {
		style.color = color;
		any = true;
	}
	for (const key of ["surface", "headerSurface", "contentSurface"] as const) {
		if (raw[key] === undefined) continue;
		const surface = parseSurface(raw[key], issues, `${path}.${key}`);
		if (surface !== null) {
			style[key] = surface;
			any = true;
		}
	}
	for (const key of ["separatorColor", "titleColor", "bodyColor", "linkColor"] as const) {
		if (raw[key] === undefined) continue;
		const parsed = parseColorOr(raw[key], issues, `${path}.${key}`);
		if (parsed !== null) {
			style[key] = parsed;
			any = true;
		}
	}

	if (raw["icon"] !== undefined) {
		if (!isPlainObject(raw["icon"])) {
			issues.push({
				code: "CALLOUT_INVALID_ICON",
				severity: "warning",
				path: `${path}.icon`,
				message: "Icon must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const icon: Writable<CalloutIconStyle> = {};
			let iconAny = false;
			const hidden = raw["icon"]["hidden"];
			if (hidden !== undefined) {
				if (typeof hidden === "boolean") {
					icon.hidden = hidden;
					iconAny = true;
				} else {
					issues.push({
						code: "CALLOUT_INVALID_BOOLEAN",
						severity: "warning",
						path: `${path}.icon.hidden`,
						message: "Hidden must be a boolean.",
						safeAction: "ignore-property",
					});
				}
			}
			const iconColor = raw["icon"]["color"];
			if (iconColor !== undefined) {
				const parsed = parseColorOr(iconColor, issues, `${path}.icon.color`);
				if (parsed !== null) {
					icon.color = parsed;
					iconAny = true;
				}
			}
			const sizePx = clampInt(raw["icon"]["sizePx"], 8, 48);
			if (raw["icon"]["sizePx"] !== undefined) {
				if (sizePx === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.icon.sizePx`,
						message: "Icon sizePx must be an integer in [8, 48].",
						safeAction: "ignore-property",
					});
				} else {
					icon.sizePx = sizePx;
					iconAny = true;
				}
			}
			const iconOpacity = clampNum(raw["icon"]["opacity"], 0, 1);
			if (raw["icon"]["opacity"] !== undefined) {
				if (iconOpacity === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.icon.opacity`,
						message: "Icon opacity must be a number in [0, 1].",
						safeAction: "ignore-property",
					});
				} else {
					icon.opacity = iconOpacity;
					iconAny = true;
				}
			}
			const lucideId = raw["icon"]["lucideId"];
			if (lucideId !== undefined) {
				if (typeof lucideId === "string" && isSupportedLucideIconId(lucideId)) {
					icon.lucideId = lucideId;
					iconAny = true;
				} else {
					issues.push({
						code: "CALLOUT_INVALID_LUCIDE_ID",
						severity: "warning",
						path: `${path}.icon.lucideId`,
						message:
							"Icon replacement must be a built-in Lucide icon ID; HTML/SVG is never accepted.",
						safeAction: "ignore-property",
					});
				}
			}
			if (iconAny) {
				style.icon = icon;
				any = true;
			}
		}
	}

	if (raw["border"] !== undefined) {
		if (!isPlainObject(raw["border"])) {
			issues.push({
				code: "CALLOUT_INVALID_BORDER",
				severity: "warning",
				path: `${path}.border`,
				message: "Border must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const border: Writable<CalloutBorder> = {};
			let borderAny = false;
			if (raw["border"]["mode"] !== undefined) {
				const mode = parseOneOf(
					raw["border"]["mode"],
					BORDER_MODES,
					issues,
					`${path}.border.mode`,
					"CALLOUT_INVALID_BORDER",
				);
				if (mode !== null) {
					border.mode = mode;
					borderAny = true;
				}
			}
			const widthPx = clampInt(raw["border"]["widthPx"], 0, 16);
			if (raw["border"]["widthPx"] !== undefined) {
				if (widthPx === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.border.widthPx`,
						message: "Border widthPx must be an integer in [0, 16].",
						safeAction: "ignore-property",
					});
				} else {
					border.widthPx = widthPx;
					borderAny = true;
				}
			}
			if (raw["border"]["style"] !== undefined) {
				const bs = parseOneOf(
					raw["border"]["style"],
					BORDER_STYLES,
					issues,
					`${path}.border.style`,
					"CALLOUT_INVALID_BORDER",
				);
				if (bs !== null) {
					border.style = bs;
					borderAny = true;
				}
			}
			if (raw["border"]["color"] !== undefined) {
				const bc = parseColorOr(raw["border"]["color"], issues, `${path}.border.color`);
				if (bc !== null) {
					border.color = bc;
					borderAny = true;
				}
			}
			const opacity = clampNum(raw["border"]["opacity"], 0, 1);
			if (raw["border"]["opacity"] !== undefined) {
				if (opacity === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.border.opacity`,
						message: "Border opacity must be a number in [0, 1].",
						safeAction: "ignore-property",
					});
				} else {
					border.opacity = opacity;
					borderAny = true;
				}
			}
			for (const side of ["start", "end", "top", "bottom"] as const) {
				const sideVal = raw["border"][side];
				if (sideVal === undefined) continue;
				if (typeof sideVal === "boolean") {
					border[side] = sideVal;
					borderAny = true;
					continue;
				}
				if (isPlainObject(sideVal)) {
					const sideStyle: Writable<CalloutBorderSide> = {};
					let sideAny = false;
					const sideWidth = clampInt(sideVal["widthPx"], 0, 16);
					if (sideVal["widthPx"] !== undefined) {
						if (sideWidth === null) {
							issues.push({
								code: "CALLOUT_INVALID_NUMBER",
								severity: "warning",
								path: `${path}.border.${side}.widthPx`,
								message: "Side widthPx must be an integer in [0, 16].",
								safeAction: "ignore-property",
							});
						} else {
							sideStyle.widthPx = sideWidth;
							sideAny = true;
						}
					}
					if (sideVal["style"] !== undefined) {
						const ss = parseOneOf(
							sideVal["style"],
							BORDER_STYLES,
							issues,
							`${path}.border.${side}.style`,
							"CALLOUT_INVALID_BORDER",
						);
						if (ss !== null) {
							sideStyle.style = ss;
							sideAny = true;
						}
					}
					if (sideVal["color"] !== undefined) {
						const sc = parseColorOr(
							sideVal["color"],
							issues,
							`${path}.border.${side}.color`,
						);
						if (sc !== null) {
							sideStyle.color = sc;
							sideAny = true;
						}
					}
					const sideOpacity = clampNum(sideVal["opacity"], 0, 1);
					if (sideVal["opacity"] !== undefined) {
						if (sideOpacity === null) {
							issues.push({
								code: "CALLOUT_INVALID_NUMBER",
								severity: "warning",
								path: `${path}.border.${side}.opacity`,
								message: "Side opacity must be a number in [0, 1].",
								safeAction: "ignore-property",
							});
						} else {
							sideStyle.opacity = sideOpacity;
							sideAny = true;
						}
					}
					if (sideAny) {
						border[side] = sideStyle;
						borderAny = true;
					}
					continue;
				}
				issues.push({
					code: "CALLOUT_INVALID_BOOLEAN",
					severity: "warning",
					path: `${path}.border.${side}`,
					message:
						"Side must be a boolean flag or an object with widthPx/style/color/opacity.",
					safeAction: "ignore-property",
				});
			}
			if (borderAny) {
				style.border = border;
				any = true;
			}
		}
	}

	if (raw["radius"] !== undefined) {
		if (!isPlainObject(raw["radius"])) {
			issues.push({
				code: "CALLOUT_INVALID_RADIUS",
				severity: "warning",
				path: `${path}.radius`,
				message: "Radius must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const radius: Writable<CalloutRadius> = {};
			let radiusAny = false;
			const px = clampInt(raw["radius"]["px"], 0, 32);
			if (raw["radius"]["px"] !== undefined) {
				if (px === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.radius.px`,
						message: "Radius px must be an integer in [0, 32].",
						safeAction: "ignore-property",
					});
				} else {
					radius.px = px;
					radiusAny = true;
				}
			}
			for (const corner of [
				"topLeftPx",
				"topRightPx",
				"bottomRightPx",
				"bottomLeftPx",
			] as const) {
				const val = clampInt(raw["radius"][corner], 0, 32);
				if (raw["radius"][corner] === undefined) continue;
				if (val === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.radius.${corner}`,
						message: "Corner radius must be an integer in [0, 32].",
						safeAction: "ignore-property",
					});
				} else {
					radius[corner] = val;
					radiusAny = true;
				}
			}
			if (radiusAny) {
				style.radius = radius;
				any = true;
			}
		}
	}

	if (raw["shadow"] !== undefined) {
		if (!isPlainObject(raw["shadow"])) {
			issues.push({
				code: "CALLOUT_INVALID_SHADOW",
				severity: "warning",
				path: `${path}.shadow`,
				message: "Shadow must be a structured object; raw CSS is never accepted.",
				safeAction: "ignore-property",
			});
		} else {
			const shadow: Writable<CalloutShadow> = {};
			let shadowAny = false;
			const numericFields: readonly [
				"offsetX" | "offsetY" | "blurPx" | "spreadPx",
				number,
				number,
			][] = [
				["offsetX", -64, 64],
				["offsetY", -64, 64],
				["blurPx", 0, 64],
				["spreadPx", 0, 32],
			];
			for (const [field, min, max] of numericFields) {
				const val = clampInt(raw["shadow"][field], min, max);
				if (raw["shadow"][field] === undefined) continue;
				if (val === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.shadow.${field}`,
						message: `Shadow ${field} must be an integer in [${min}, ${max}].`,
						safeAction: "ignore-property",
					});
				} else {
					shadow[field] = val;
					shadowAny = true;
				}
			}
			if (raw["shadow"]["color"] !== undefined) {
				const sc = parseColorOr(raw["shadow"]["color"], issues, `${path}.shadow.color`);
				if (sc !== null) {
					shadow.color = sc;
					shadowAny = true;
				}
			}
			const inset = raw["shadow"]["inset"];
			if (inset !== undefined) {
				if (typeof inset === "boolean") {
					shadow.inset = inset;
					shadowAny = true;
				} else {
					issues.push({
						code: "CALLOUT_INVALID_BOOLEAN",
						severity: "warning",
						path: `${path}.shadow.inset`,
						message: "Shadow inset must be a boolean.",
						safeAction: "ignore-property",
					});
				}
			}
			if (shadowAny) {
				style.shadow = shadow;
				any = true;
			}
		}
	}

	if (raw["glow"] !== undefined) {
		if (!isPlainObject(raw["glow"])) {
			issues.push({
				code: "CALLOUT_INVALID_GLOW",
				severity: "warning",
				path: `${path}.glow`,
				message: "Glow must be a structured object; raw CSS is never accepted.",
				safeAction: "ignore-property",
			});
		} else {
			const glow: Writable<CalloutGlow> = {};
			let glowAny = false;
			const blurPx = clampInt(raw["glow"]["blurPx"], 0, 64);
			if (raw["glow"]["blurPx"] !== undefined) {
				if (blurPx === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.glow.blurPx`,
						message: "Glow blurPx must be an integer in [0, 64].",
						safeAction: "ignore-property",
					});
				} else {
					glow.blurPx = blurPx;
					glowAny = true;
				}
			}
			if (raw["glow"]["color"] !== undefined) {
				const gc = parseColorOr(raw["glow"]["color"], issues, `${path}.glow.color`);
				if (gc !== null) {
					glow.color = gc;
					glowAny = true;
				}
			}
			const gOpacity = clampNum(raw["glow"]["opacity"], 0, 1);
			if (raw["glow"]["opacity"] !== undefined) {
				if (gOpacity === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.glow.opacity`,
						message: "Glow opacity must be a number in [0, 1].",
						safeAction: "ignore-property",
					});
				} else {
					glow.opacity = gOpacity;
					glowAny = true;
				}
			}
			if (glowAny) {
				style.glow = glow;
				any = true;
			}
		}
	}

	if (raw["typography"] !== undefined) {
		if (!isPlainObject(raw["typography"])) {
			issues.push({
				code: "CALLOUT_INVALID_TYPOGRAPHY",
				severity: "warning",
				path: `${path}.typography`,
				message: "Typography must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const typography: Writable<CalloutTypography> = {};
			let typoAny = false;
			const weight = clampInt(raw["typography"]["titleWeight"], 100, 900);
			if (raw["typography"]["titleWeight"] !== undefined) {
				if (weight === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.typography.titleWeight`,
						message: "Title weight must be an integer in [100, 900].",
						safeAction: "ignore-property",
					});
				} else {
					typography.titleWeight = weight;
					typoAny = true;
				}
			}
			for (const field of ["titleSizePx", "bodySizePx"] as const) {
				const val = clampInt(raw["typography"][field], 8, 48);
				if (raw["typography"][field] === undefined) continue;
				if (val === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.typography.${field}`,
						message: "Font size must be an integer in [8, 48].",
						safeAction: "ignore-property",
					});
				} else {
					typography[field] = val;
					typoAny = true;
				}
			}
			if (raw["typography"]["titleAlign"] !== undefined) {
				const align = raw["typography"]["titleAlign"];
				if (align === "start" || align === "center" || align === "end") {
					typography.titleAlign = align;
					typoAny = true;
				} else {
					issues.push({
						code: "CALLOUT_INVALID_ENUM",
						severity: "warning",
						path: `${path}.typography.titleAlign`,
						message: 'titleAlign must be "start", "center" or "end".',
						safeAction: "ignore-property",
					});
				}
			}
			if (raw["typography"]["bodyLineHeight"] !== undefined) {
				const lh = clampNum(raw["typography"]["bodyLineHeight"], 1.0, 2.5);
				if (lh === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.typography.bodyLineHeight`,
						message: "bodyLineHeight must be a number in [1.0, 2.5].",
						safeAction: "ignore-property",
					});
				} else {
					typography.bodyLineHeight = lh;
					typoAny = true;
				}
			}
			if (typoAny) {
				style.typography = typography;
				any = true;
			}
		}
	}

	if (raw["spacing"] !== undefined) {
		if (!isPlainObject(raw["spacing"])) {
			issues.push({
				code: "CALLOUT_INVALID_SPACING",
				severity: "warning",
				path: `${path}.spacing`,
				message: "Spacing must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const spacing: Writable<CalloutSpacing> = {};
			let spacingAny = false;
			for (const [field, max] of [
				["paddingXPx", 48],
				["paddingYPx", 48],
				["titleGapPx", 32],
				["contentTopGapPx", 32],
				["headerPaddingXPx", 48],
				["headerPaddingYPx", 32],
				["contentPaddingXPx", 48],
				["contentPaddingYPx", 48],
				["marginBlockPx", 48],
			] as const) {
				const val = clampInt(raw["spacing"][field], 0, max);
				if (raw["spacing"][field] === undefined) continue;
				if (val === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.spacing.${field}`,
						message: "Spacing values must be integers in [0, " + max + "].",
						safeAction: "ignore-property",
					});
				} else {
					spacing[field] = val;
					spacingAny = true;
				}
			}
			if (spacingAny) {
				style.spacing = spacing;
				any = true;
			}
		}
	}

	if (raw["layout"] !== undefined) {
		if (!isPlainObject(raw["layout"])) {
			issues.push({
				code: "CALLOUT_INVALID_LAYOUT",
				severity: "warning",
				path: `${path}.layout`,
				message: "Layout must be an object.",
				safeAction: "ignore-property",
			});
		} else {
			const layout: Writable<CalloutLayout> = {};
			let layoutAny = false;
			if (raw["layout"]["maxWidthPx"] !== undefined) {
				const maxWidthPx = clampInt(raw["layout"]["maxWidthPx"], 120, 2000);
				if (maxWidthPx === null) {
					issues.push({
						code: "CALLOUT_INVALID_NUMBER",
						severity: "warning",
						path: `${path}.layout.maxWidthPx`,
						message: "maxWidthPx must be an integer in [120, 2000].",
						safeAction: "ignore-property",
					});
				} else {
					layout.maxWidthPx = maxWidthPx;
					layoutAny = true;
				}
			}
			if (raw["layout"]["align"] !== undefined) {
				const align = raw["layout"]["align"];
				if (align === "start" || align === "center" || align === "end") {
					layout.align = align;
					layoutAny = true;
				} else {
					issues.push({
						code: "CALLOUT_INVALID_ENUM",
						severity: "warning",
						path: `${path}.layout.align`,
						message: 'align must be "start", "center" or "end".',
						safeAction: "ignore-property",
					});
				}
			}
			if (layoutAny) {
				style.layout = layout;
				any = true;
			}
		}
	}

	if (raw["density"] !== undefined) {
		const d = raw["density"];
		if (d === "compact" || d === "standard" || d === "spacious") {
			style.density = d;
			any = true;
		} else {
			issues.push({
				code: "CALLOUT_INVALID_ENUM",
				severity: "warning",
				path: `${path}.density`,
				message: 'density must be "compact", "standard" or "spacious".',
				safeAction: "ignore-property",
			});
		}
	}

	return any ? style : null;
}

/**
 * Parse and strictly validate the palette `callouts` tree into the typed
 * contract. Unknown keys, invalid values and unknown families produce
 * warning diagnostics and are ignored (never emitted to CSS).
 */
export function parseCalloutContract(callouts: Readonly<Record<string, unknown>> | undefined): {
	contract: CalloutContract;
	issues: ValidationIssue[];
} {
	const issues: ValidationIssue[] = [];
	const families: Partial<Record<CalloutFamily, CalloutFamilyStyle>> = {};
	let defaults: CalloutFamilyStyle = {};

	if (callouts !== undefined && !isPlainObject(callouts)) {
		issues.push({
			code: "CALLOUT_INVALID_TREE",
			severity: "warning",
			path: "callouts",
			message: "Callouts must be an object.",
			safeAction: "ignore-branch",
		});
		return { contract: { defaults, families }, issues };
	}

	if (callouts !== undefined) {
		if (callouts["defaults"] !== undefined) {
			const parsed = parseCalloutStyle(callouts["defaults"], issues, "callouts.defaults");
			if (parsed !== null) defaults = parsed;
		}
		if (callouts["families"] !== undefined) {
			if (isPlainObject(callouts["families"])) {
				for (const [key, value] of Object.entries(callouts["families"])) {
					const family = CALLOUT_ALIAS_TO_FAMILY[key.toLowerCase()];
					if (family === undefined) {
						issues.push({
							code: "CALLOUT_UNKNOWN_FAMILY",
							severity: "warning",
							path: `callouts.families.${key}`,
							message: "Unknown callout family or alias; value is ignored.",
							safeAction: "ignore-property",
						});
						continue;
					}
					const parsed = parseCalloutStyle(value, issues, `callouts.families.${key}`);
					if (parsed !== null) families[family] = mergeFamilyStyle(families[family], parsed);
				}
			} else {
				issues.push({
					code: "CALLOUT_INVALID_STYLE",
					severity: "warning",
					path: "callouts.families",
					message: "Families must be an object.",
					safeAction: "ignore-property",
				});
			}
		}
		for (const [key, value] of Object.entries(callouts)) {
			if ((RESERVED_CALLOUT_KEYS as readonly string[]).includes(key)) continue;
			const family = CALLOUT_ALIAS_TO_FAMILY[key.toLowerCase()];
			if (family === undefined) {
				issues.push({
					code: "CALLOUT_UNKNOWN_FAMILY",
					severity: "warning",
					path: `callouts.${key}`,
					message: "Unknown callout family or alias; value is ignored.",
					safeAction: "ignore-property",
				});
				continue;
			}
			const parsed = parseCalloutStyle(value, issues, `callouts.${key}`);
			if (parsed !== null) families[family] = { ...families[family], ...parsed };
		}
	}

	return { contract: { defaults, families }, issues };
}

function mergeSide(
	base: boolean | CalloutBorderSide | undefined,
	override: boolean | CalloutBorderSide | undefined,
): boolean | CalloutBorderSide | undefined {
	if (override === undefined) return base;
	if (
		typeof base === "object" &&
		base !== null &&
		typeof override === "object" &&
		override !== null
	) {
		return { ...base, ...override };
	}
	return override;
}

function mergeBorder(
	base: CalloutBorder | undefined,
	override: CalloutBorder | undefined,
): CalloutBorder | undefined {
	if (override === undefined) return base;
	if (base === undefined) return override;
	const merged = { ...base, ...override } as {
		-readonly [Key in keyof CalloutBorder]?: CalloutBorder[Key];
	};
	for (const side of ["start", "end", "top", "bottom"] as const) {
		const value = mergeSide(base[side], override[side]);
		if (value === undefined) delete merged[side];
		else merged[side] = value;
	}
	return merged;
}

function mergeFamilyStyle(
	base: CalloutFamilyStyle | undefined,
	override: CalloutFamilyStyle,
): CalloutFamilyStyle {
	const defaults = base ?? {};
	const icon =
		defaults.icon || override.icon
			? { ...defaults.icon, ...override.icon }
			: undefined;
	const border = mergeBorder(defaults.border, override.border);
	const radius =
		defaults.radius || override.radius
			? { ...defaults.radius, ...override.radius }
			: undefined;
	const shadow =
		defaults.shadow || override.shadow
			? { ...defaults.shadow, ...override.shadow }
			: undefined;
	const glow =
		defaults.glow || override.glow
			? { ...defaults.glow, ...override.glow }
			: undefined;
	const typography =
		defaults.typography || override.typography
			? { ...defaults.typography, ...override.typography }
			: undefined;
	const spacing =
		defaults.spacing || override.spacing
			? { ...defaults.spacing, ...override.spacing }
			: undefined;
	const layout =
		defaults.layout || override.layout
			? { ...defaults.layout, ...override.layout }
			: undefined;
	return {
		...defaults,
		...override,
		...(icon !== undefined ? { icon } : {}),
		...(border !== undefined ? { border } : {}),
		...(radius !== undefined ? { radius } : {}),
		...(shadow !== undefined ? { shadow } : {}),
		...(glow !== undefined ? { glow } : {}),
		...(typography !== undefined ? { typography } : {}),
		...(spacing !== undefined ? { spacing } : {}),
		...(layout !== undefined ? { layout } : {}),
	};
}

/** Merge order: defaults < flat family entry < families entry, including partial nested overrides. */
export function resolveFamilyStyle(
	contract: CalloutContract,
	family: CalloutFamily,
): CalloutFamilyStyle {
	const override = contract.families[family];
	return override === undefined ? contract.defaults : mergeFamilyStyle(contract.defaults, override);
}

/** All families covered by the contract (exactly the 12 canonical families). */
export function contractFamilyList(): readonly CalloutFamily[] {
	return CALLOUT_FAMILIES;
}
