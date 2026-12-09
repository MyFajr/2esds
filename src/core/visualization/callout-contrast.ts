import {
	parseColorToRgba,
	relativeLuminanceOf,
	type RgbaColor,
	type RgbColor,
} from "../palette/color";
import {
	resolveFamilyStyle,
	type CalloutContract,
	type CalloutFamilyStyle,
	type CalloutSurface,
} from "./callout-contract";
import { CALLOUT_FAMILIES } from "./callout-styles";

interface SemanticStyle {
	readonly color?: string;
}

export const CALLOUT_CONTRAST_BODY_MIN = 4.5;
export const CALLOUT_CONTRAST_LARGE_MIN = 3;
export const CALLOUT_CONTRAST_UI_MIN = 3;
const GRADIENT_INTERVALS = 256;

export interface CalloutContrastInput {
	readonly contract: CalloutContract;
	readonly semanticStyles: Readonly<Record<string, SemanticStyle>>;
	/** Actual opaque page surfaces. Empty means the underlying surface is unknown. */
	readonly pageBackgrounds?: readonly string[];
	readonly bodyMin?: number;
	readonly largeMin?: number;
}

export interface CalloutContrastDiagnostic {
	readonly code: "CALLOUT_CONTRAST_LOW" | "CALLOUT_CONTRAST_UNKNOWN";
	readonly severity: "warning";
	readonly path: string;
	readonly message: string;
	readonly safeAction: "adjust-color" | "provide-surface";
}

interface ChannelBounds {
	readonly rMin: number;
	readonly rMax: number;
	readonly gMin: number;
	readonly gMax: number;
	readonly bMin: number;
	readonly bMax: number;
}

interface LuminanceBounds {
	readonly min: number;
	readonly max: number;
}

function exactBounds(color: RgbColor): ChannelBounds {
	return {
		rMin: color.r,
		rMax: color.r,
		gMin: color.g,
		gMax: color.g,
		bMin: color.b,
		bMax: color.b,
	};
}

function rgbOf(color: RgbaColor): RgbColor {
	return { r: color.r, g: color.g, b: color.b };
}

function compositeColor(color: RgbaColor, background: RgbColor): RgbColor {
	return {
		r: color.r * color.a + background.r * (1 - color.a),
		g: color.g * color.a + background.g * (1 - color.a),
		b: color.b * color.a + background.b * (1 - color.a),
	};
}

function compositeColorBounds(color: RgbaColor, background: ChannelBounds): ChannelBounds {
	const alpha = color.a;
	const channel = (value: number, min: number, max: number): [number, number] => {
		const first = value * alpha + min * (1 - alpha);
		const second = value * alpha + max * (1 - alpha);
		return [Math.min(first, second), Math.max(first, second)];
	};
	const [rMin, rMax] = channel(color.r, background.rMin, background.rMax);
	const [gMin, gMax] = channel(color.g, background.gMin, background.gMax);
	const [bMin, bMax] = channel(color.b, background.bMin, background.bMax);
	return { rMin, rMax, gMin, gMax, bMin, bMax };
}

function boundsBetween(first: RgbColor, second: RgbColor): ChannelBounds {
	return {
		rMin: Math.min(first.r, second.r),
		rMax: Math.max(first.r, second.r),
		gMin: Math.min(first.g, second.g),
		gMax: Math.max(first.g, second.g),
		bMin: Math.min(first.b, second.b),
		bMax: Math.max(first.b, second.b),
	};
}

function lerpRgb(first: RgbColor, second: RgbColor, amount: number): RgbColor {
	return {
		r: first.r + (second.r - first.r) * amount,
		g: first.g + (second.g - first.g) * amount,
		b: first.b + (second.b - first.b) * amount,
	};
}

function parsePageBackgrounds(values: readonly string[]): RgbColor[] {
	const parsed: RgbColor[] = [];
	for (const value of values) {
		const color = parseColorToRgba(value);
		if (color === null || color.a < 1) return [];
		parsed.push(rgbOf(color));
	}
	return parsed;
}

/**
 * Produces conservative RGB-channel bounds for every possible rendered surface.
 * Gradient segments are subdivided into intervals; channel interpolation is
 * bounded at each interval, so this cannot produce a false contrast pass.
 */
function surfaceBounds(
	surface: CalloutSurface | undefined,
	accent: RgbaColor | null,
	pageBackgrounds: readonly RgbColor[],
): ChannelBounds[] {
	if (surface === undefined) {
		if (accent === null || pageBackgrounds.length === 0) return [];
		const wash = { ...accent, a: accent.a * 0.08 };
		return pageBackgrounds.map((background) => exactBounds(compositeColor(wash, background)));
	}

	if (surface.type === "transparent") {
		return pageBackgrounds.map((background) => exactBounds(background));
	}

	if (surface.type === "solid") {
		const color = parseColorToRgba(surface.color);
		if (color === null) return [];
		if (color.a >= 1) return [exactBounds(rgbOf(color))];
		if (pageBackgrounds.length === 0) return [];
		return pageBackgrounds.map((background) => exactBounds(compositeColor(color, background)));
	}

	if (surface.type === "alpha") {
		const color = parseColorToRgba(surface.color);
		if (color === null) return [];
		const effective = { ...color, a: color.a * surface.alpha };
		if (effective.a >= 1) return [exactBounds(rgbOf(effective))];
		if (pageBackgrounds.length === 0) return [];
		return pageBackgrounds.map((background) =>
			exactBounds(compositeColor(effective, background)),
		);
	}

	const fallback = parseColorToRgba(surface.fallback);
	const stops = surface.stops.map((stop) => ({
		color: parseColorToRgba(stop.color),
	}));
	if (fallback === null || stops.length < 2 || stops.some((stop) => stop.color === null)) {
		return [];
	}
	const parsedStops = stops.map((stop) => stop.color!);
	const needsPageBackground = fallback.a < 1 || parsedStops.some((color) => color.a < 1);
	if (needsPageBackground && pageBackgrounds.length === 0) return [];

	const bounds: ChannelBounds[] = [];
	if (fallback.a >= 1) {
		bounds.push(exactBounds(rgbOf(fallback)));
	} else {
		for (const background of pageBackgrounds) {
			bounds.push(exactBounds(compositeColor(fallback, background)));
		}
	}

	const backgrounds: Array<RgbColor | null> = parsedStops.some((color) => color.a < 1)
		? [...pageBackgrounds]
		: [null];
	for (let index = 0; index < parsedStops.length - 1; index += 1) {
		const from = parsedStops[index]!;
		const to = parsedStops[index + 1]!;
		for (const background of backgrounds) {
			const first = background === null ? rgbOf(from) : compositeColor(from, background);
			const last = background === null ? rgbOf(to) : compositeColor(to, background);
			for (let step = 0; step < GRADIENT_INTERVALS; step += 1) {
				const start = step / GRADIENT_INTERVALS;
				const end = (step + 1) / GRADIENT_INTERVALS;
				bounds.push(boundsBetween(lerpRgb(first, last, start), lerpRgb(first, last, end)));
			}
		}
	}
	return bounds;
}

function luminanceBounds(channels: ChannelBounds): LuminanceBounds {
	return {
		min: relativeLuminanceOf({
			r: channels.rMin,
			g: channels.gMin,
			b: channels.bMin,
		}),
		max: relativeLuminanceOf({
			r: channels.rMax,
			g: channels.gMax,
			b: channels.bMax,
		}),
	};
}

/** Conservative lower bound between two luminance intervals. */
function contrastBetweenBounds(foreground: LuminanceBounds, background: LuminanceBounds): number {
	if (foreground.min > background.max) {
		return (foreground.min + 0.05) / (background.max + 0.05);
	}
	if (background.min > foreground.max) {
		return (background.min + 0.05) / (foreground.max + 0.05);
	}
	return 1;
}

function worstContrast(
	foreground: RgbaColor,
	backgrounds: readonly ChannelBounds[],
): number | null {
	if (backgrounds.length === 0) return null;
	let worst = Number.POSITIVE_INFINITY;
	for (const background of backgrounds) {
		const foregroundChannels =
			foreground.a >= 1
				? exactBounds(rgbOf(foreground))
				: compositeColorBounds(foreground, background);
		const ratio = contrastBetweenBounds(
			luminanceBounds(foregroundChannels),
			luminanceBounds(background),
		);
		worst = Math.min(worst, ratio);
	}
	return Number.isFinite(worst) ? worst : null;
}

function titleThreshold(style: CalloutFamilyStyle, bodyMin: number, largeMin: number): number {
	const size = style.typography?.titleSizePx ?? 16;
	const weight = style.typography?.titleWeight ?? 600;
	return size >= 18 || (size >= 14 && weight >= 700) ? largeMin : bodyMin;
}

function low(path: string, ratio: number, threshold: number): CalloutContrastDiagnostic {
	return {
		code: "CALLOUT_CONTRAST_LOW",
		severity: "warning",
		path,
		message:
			"Conservative contrast lower bound " +
			ratio.toFixed(2) +
			":1 is below " +
			threshold.toFixed(2) +
			":1.",
		safeAction: "adjust-color",
	};
}

function unknown(path: string): CalloutContrastDiagnostic {
	return {
		code: "CALLOUT_CONTRAST_UNKNOWN",
		severity: "warning",
		path,
		message:
			"Contrast cannot be proven because the effective foreground or underlying surface is unknown.",
		safeAction: "provide-surface",
	};
}

function checkColor(
	path: string,
	raw: string | undefined,
	backgrounds: readonly ChannelBounds[],
	threshold: number,
): CalloutContrastDiagnostic[] {
	if (raw === undefined) return [unknown(path)];
	const foreground = parseColorToRgba(raw);
	if (foreground === null) return [unknown(path)];
	const ratio = worstContrast(foreground, backgrounds);
	if (ratio === null) return [unknown(path)];
	return ratio < threshold ? [low(path, ratio, threshold)] : [];
}

function sideNames(mode: string): Array<"top" | "bottom" | "start" | "end"> {
	if (mode === "logical") return ["start", "end"];
	if (mode === "sides") return ["top", "bottom", "start", "end"];
	if (mode === "none") return [];
	return ["top", "bottom", "start", "end"];
}

function borderSideValue(
	style: CalloutFamilyStyle,
	side: "top" | "bottom" | "start" | "end",
	mode: string,
): boolean | { color?: string; opacity?: number } | undefined {
	if (mode === "all") return true;
	const value = style.border?.[side];
	if (mode === "logical" && value === undefined) return side === "start";
	return value;
}

/** Compute per-family contrast diagnostics using the same merged family contract as CSS emission. */
export function computeCalloutContrastDiagnostics(
	input: CalloutContrastInput,
): CalloutContrastDiagnostic[] {
	const issues: CalloutContrastDiagnostic[] = [];
	const bodyMin = input.bodyMin ?? CALLOUT_CONTRAST_BODY_MIN;
	const largeMin = input.largeMin ?? CALLOUT_CONTRAST_LARGE_MIN;
	const pageBackgrounds = parsePageBackgrounds(input.pageBackgrounds ?? []);
	const pageBounds = pageBackgrounds.map((background) => exactBounds(background));
	for (const family of CALLOUT_FAMILIES) {
		const style = resolveFamilyStyle(input.contract, family);
		const accentRaw = style.color ?? input.semanticStyles["st-da"]?.color ?? null;
		const accent = accentRaw === null ? null : parseColorToRgba(accentRaw);
		const titleSurface = style.headerSurface ?? style.surface;
		const bodySurface = style.contentSurface ?? style.surface;
		const titleBounds = surfaceBounds(titleSurface, accent, pageBackgrounds);
		const bodyBounds = surfaceBounds(bodySurface, accent, pageBackgrounds);
		const titleColorRaw = style.titleColor ?? accentRaw ?? undefined;
		const bodyColorRaw = style.bodyColor;
		const titlePath = "callouts." + family + ".titleColor";
		const bodyPath = "callouts." + family + ".bodyColor";

		issues.push(
			...checkColor(
				titlePath,
				titleColorRaw,
				titleBounds,
				titleThreshold(style, bodyMin, largeMin),
			),
		);
		issues.push(...checkColor(bodyPath, bodyColorRaw, bodyBounds, bodyMin));

		const linkColorRaw = style.linkColor ?? bodyColorRaw;
		issues.push(
			...checkColor("callouts." + family + ".linkColor", linkColorRaw, bodyBounds, bodyMin),
		);

		if (style.icon?.hidden !== true) {
			const iconColorRaw = style.icon?.color ?? titleColorRaw;
			issues.push(
				...checkColor(
					"callouts." + family + ".icon.color",
					iconColorRaw,
					titleBounds,
					CALLOUT_CONTRAST_UI_MIN,
				),
			);
		}

		if (style.separatorColor !== undefined) {
			issues.push(
				...checkColor(
					"callouts." + family + ".separatorColor",
					style.separatorColor,
					[...titleBounds, ...bodyBounds],
					CALLOUT_CONTRAST_UI_MIN,
				),
			);
		}

		const borderMode = style.border?.mode ?? "all";
		const borderAdjacentBounds = [...pageBounds, ...titleBounds, ...bodyBounds];
		if (borderMode !== "none" && (style.border !== undefined || accent !== null)) {
			for (const side of sideNames(borderMode)) {
				const sideValue = borderSideValue(style, side, borderMode);
				if (sideValue === false || sideValue === undefined) continue;
				const sideStyle =
					typeof sideValue === "object" && sideValue !== null ? sideValue : undefined;
				const rawColor = sideStyle?.color ?? style.border?.color ?? accentRaw ?? undefined;
				const opacity = sideStyle?.opacity ?? style.border?.opacity ?? 1;
				const borderPath = "callouts." + family + ".border." + side;
				const colorPath =
					sideStyle?.color !== undefined ? borderPath + ".color" : borderPath;
				const parsed = rawColor === undefined ? null : parseColorToRgba(rawColor);
				if (parsed === null) {
					issues.push(unknown(colorPath));
					continue;
				}
				const colorWithOpacity =
					"rgba(" +
					parsed.r +
					", " +
					parsed.g +
					", " +
					parsed.b +
					", " +
					parsed.a * opacity +
					")";
				const colorDiagnostics = checkColor(
					colorPath,
					colorWithOpacity,
					borderAdjacentBounds,
					CALLOUT_CONTRAST_UI_MIN,
				);
				if (
					pageBounds.length === 0 ||
					titleBounds.length === 0 ||
					bodyBounds.length === 0
				) {
					issues.push(unknown(colorPath));
					issues.push(
						...colorDiagnostics.filter((item) => item.code === "CALLOUT_CONTRAST_LOW"),
					);
				} else {
					issues.push(...colorDiagnostics);
				}
			}
		}

		const focusColorRaw =
			style.linkColor ?? style.bodyColor ?? style.titleColor ?? accentRaw ?? undefined;
		issues.push(
			...checkColor(
				"callouts." + family + ".focus",
				focusColorRaw,
				bodyBounds,
				CALLOUT_CONTRAST_UI_MIN,
			),
		);
	}
	return issues;
}
