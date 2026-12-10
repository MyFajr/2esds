/**
 * Background Engine (Stage 4.4) — pure conversion of planned background layers
 * into CSS custom properties / background-image fragments.
 * No DOM. No URL loading. No arbitrary CSS from data.
 */

import type { PlannedBackgroundLayer, RenderPlan } from "../visualization/types";

export type CssVariableMap = Readonly<Record<string, string>>;

import { emitBlendMode, emitColorValue, emitIdentifier } from "../visualization/css-emit";

const PREFIX = "--esds-bg";

interface ParsedColor {
	readonly red: number;
	readonly green: number;
	readonly blue: number;
	readonly alpha: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseColor(value: unknown): ParsedColor | null {
	if (typeof value !== "string") return null;
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
	if (hex?.[1]) {
		const raw = hex[1];
		if (raw.length === 3) {
			return {
				red: parseInt(raw.charAt(0) + raw.charAt(0), 16),
				green: parseInt(raw.charAt(1) + raw.charAt(1), 16),
				blue: parseInt(raw.charAt(2) + raw.charAt(2), 16),
				alpha: 1,
			};
		}
		return {
			red: parseInt(raw.slice(0, 2), 16),
			green: parseInt(raw.slice(2, 4), 16),
			blue: parseInt(raw.slice(4, 6), 16),
			alpha: raw.length === 8 ? parseInt(raw.slice(6, 8), 16) / 255 : 1,
		};
	}
	const rgb =
		/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.exec(
			value,
		);
	if (!rgb) return null;
	const red = Number(rgb[1]);
	const green = Number(rgb[2]);
	const blue = Number(rgb[3]);
	const alpha = rgb[4] === undefined ? 1 : Number(rgb[4]);
	if ([red, green, blue].some((channel) => channel > 255) || alpha < 0 || alpha > 1) {
		return null;
	}
	return { red, green, blue, alpha };
}

function withLayerOpacity(value: unknown, opacity: number): string | null {
	if (!Number.isFinite(opacity) || opacity < 0 || opacity > 1) return null;
	if (opacity === 1 && typeof value === "string" && parseColor(value)) return value;
	const color = parseColor(value);
	if (!color) return null;
	const alpha = Number((color.alpha * opacity).toFixed(4));
	return `rgba(${color.red}, ${color.green}, ${color.blue}, ${alpha})`;
}

function renderStops(params: Readonly<Record<string, unknown>>, opacity: number): string | null {
	const rawStops = params["stops"];
	if (!Array.isArray(rawStops) || rawStops.length === 0) return null;
	const stops: string[] = [];
	for (const stop of rawStops) {
		if (!isPlainObject(stop)) return null;
		const color = withLayerOpacity(stop["color"], opacity);
		if (!color) return null;
		const position = stop["position"];
		if (
			position !== undefined &&
			(typeof position !== "number" ||
				!Number.isFinite(position) ||
				position < 0 ||
				position > 1)
		) {
			return null;
		}
		const suffix = typeof position === "number" ? ` ${position * 100}%` : "";
		stops.push(`${color}${suffix}`);
	}
	return stops.join(", ");
}

function renderPosition(params: Readonly<Record<string, unknown>>): string | null {
	const raw = params["position"];
	if (raw === undefined) return "50% 50%";
	if (!isPlainObject(raw)) return null;
	const x = raw["x"];
	const y = raw["y"];
	if (
		typeof x !== "number" ||
		typeof y !== "number" ||
		!Number.isFinite(x) ||
		!Number.isFinite(y) ||
		x < 0 ||
		x > 1 ||
		y < 0 ||
		y > 1
	) {
		return null;
	}
	return `${x * 100}% ${y * 100}%`;
}

function renderAngle(value: unknown, fallback: number): number | null {
	if (value === undefined) return fallback;
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Convert a single planned layer into a CSS background-image fragment.
 * Unsupported or malformed descriptors return null so the caller keeps fallback.
 * Opacity is folded into each colour stop; it is not merely stored as metadata.
 */
export function layerToBackgroundImage(layer: PlannedBackgroundLayer): string | null {
	if (layer.status !== "applied") return null;
	const { effectType, params, opacity } = layer;

	if (effectType === "solid") {
		const color = withLayerOpacity(params["color"], opacity);
		return color ? `linear-gradient(${color}, ${color})` : null;
	}

	const stops = renderStops(params, opacity);
	if (!stops) return null;

	if (effectType === "linear" || effectType === "repeating-linear") {
		const angle = renderAngle(params["angleDeg"], 180);
		if (angle === null) return null;
		const fn =
			effectType === "repeating-linear" ? "repeating-linear-gradient" : "linear-gradient";
		return `${fn}(${angle}deg, ${stops})`;
	}

	if (effectType === "radial" || effectType === "repeating-radial") {
		const shape = params["shape"] === undefined ? "circle" : params["shape"];
		if (shape !== "circle" && shape !== "ellipse") return null;
		const position = renderPosition(params);
		if (!position) return null;
		const fn =
			effectType === "repeating-radial" ? "repeating-radial-gradient" : "radial-gradient";
		return `${fn}(${shape} at ${position}, ${stops})`;
	}

	if (effectType === "conic" || effectType === "repeating-conic") {
		const angle = renderAngle(params["fromAngleDeg"], 0);
		const position = renderPosition(params);
		if (angle === null || !position) return null;
		const fn = effectType === "repeating-conic" ? "repeating-conic-gradient" : "conic-gradient";
		return `${fn}(from ${angle}deg at ${position}, ${stops})`;
	}

	return null;
}

/**
 * Build CSS variables for the background system from a render plan.
 */
export function buildBackgroundCssVariables(plan: RenderPlan): CssVariableMap {
	if (
		plan.backgroundId === undefined ||
		plan.backgroundFallback === undefined ||
		plan.baseColor === undefined
	) {
		return {};
	}
	const vars: Record<string, string> = {};
	const baseColor = emitColorValue(plan.baseColor);
	const fallbackColor = emitColorValue(plan.backgroundFallback.color);
	const backgroundId = emitIdentifier(plan.backgroundId);
	if (baseColor === null || fallbackColor === null || backgroundId === null) {
		return {};
	}
	vars[`${PREFIX}-base`] = baseColor;
	vars[`${PREFIX}-fallback`] = fallbackColor;
	vars[`${PREFIX}-id`] = backgroundId;

	const images: string[] = [];
	const blends: string[] = [];

	// CSS multiple backgrounds: first listed = topmost. Our plan is back-to-front,
	// so reverse for CSS emission.
	const layersCssOrder = [...plan.backgroundLayers].sort((a, b) => b.order - a.order);
	for (const layer of layersCssOrder) {
		const img = layerToBackgroundImage(layer);
		if (!img) continue;
		images.push(img);
		blends.push(emitBlendMode(layer.blendMode) ?? "normal");
	}

	if (images.length > 0) {
		vars[`${PREFIX}-images`] = images.join(", ");
		vars[`${PREFIX}-blend-modes`] = blends.join(", ");
	} else {
		vars[`${PREFIX}-images`] = `linear-gradient(${fallbackColor}, ${fallbackColor})`;
		vars[`${PREFIX}-blend-modes`] = "normal";
	}

	return vars;
}

/**
 * Scoped CSS rule applying background variables to the note root.
 */
export function buildBackgroundScopeRule(scopeSelector: string): string {
	return (
		`${scopeSelector}{` +
		`background-color:var(${PREFIX}-fallback);` +
		`background-image:var(${PREFIX}-images);` +
		`background-blend-mode:var(${PREFIX}-blend-modes);` +
		`background-size:cover;` +
		`background-repeat:no-repeat;` +
		`}`
	);
}
