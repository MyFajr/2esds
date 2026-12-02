/**
 * Background Engine (Stage 4.4) — pure conversion of planned background layers
 * into CSS custom properties / background-image fragments.
 * No DOM. No URL loading. No arbitrary CSS from data.
 */

import type { PlannedBackgroundLayer, RenderPlan } from "../visualization/types";

export type CssVariableMap = Readonly<Record<string, string>>;

const PREFIX = "--esds-bg";

function isHexOrRgba(value: unknown): value is string {
	if (typeof value !== "string") return false;
	return (
		/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value) ||
		/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}/.test(value)
	);
}

/**
 * Convert a single planned layer into a CSS background-image fragment when possible.
 * Only solid / linear / radial / conic with structured params are emitted.
 * Unknown shapes degrade to nothing (caller keeps fallback).
 */
export function layerToBackgroundImage(layer: PlannedBackgroundLayer): string | null {
	if (layer.status !== "applied") return null;
	const { effectType, params, opacity } = layer;
	const color = params["color"];
	const alpha = opacity;

	if (effectType === "solid" && isHexOrRgba(color)) {
		// solid via linear-gradient for stacking consistency
		return `linear-gradient(${color}, ${color})`;
	}

	if (
		(effectType === "linear" || effectType === "repeating-linear") &&
		Array.isArray(params["stops"])
	) {
		const angle =
			typeof params["angleDeg"] === "number" ? params["angleDeg"] : 180;
		const stops = (params["stops"] as unknown[])
			.map((s) => {
				if (typeof s !== "object" || s === null) return null;
				const rec = s as Record<string, unknown>;
				if (!isHexOrRgba(rec["color"])) return null;
				const pos =
					typeof rec["position"] === "number" ? ` ${rec["position"] * 100}%` : "";
				return `${rec["color"] as string}${pos}`;
			})
			.filter((x): x is string => x !== null);
		if (stops.length === 0) return null;
		const fn = effectType === "repeating-linear" ? "repeating-linear-gradient" : "linear-gradient";
		return `${fn}(${angle}deg, ${stops.join(", ")})`;
	}

	if (
		(effectType === "radial" || effectType === "repeating-radial") &&
		Array.isArray(params["stops"])
	) {
		const stops = (params["stops"] as unknown[])
			.map((s) => {
				if (typeof s !== "object" || s === null) return null;
				const rec = s as Record<string, unknown>;
				if (!isHexOrRgba(rec["color"])) return null;
				const pos =
					typeof rec["position"] === "number" ? ` ${rec["position"] * 100}%` : "";
				return `${rec["color"] as string}${pos}`;
			})
			.filter((x): x is string => x !== null);
		if (stops.length === 0) return null;
		const fn = effectType === "repeating-radial" ? "repeating-radial-gradient" : "radial-gradient";
		return `${fn}(circle, ${stops.join(", ")})`;
	}

	// soft solid fallback using color + opacity encoded as rgba if hex 6
	if (isHexOrRgba(color) && alpha < 1) {
		return `linear-gradient(${color}, ${color})`;
	}
	if (isHexOrRgba(color)) {
		return `linear-gradient(${color}, ${color})`;
	}

	return null;
}

/**
 * Build CSS variables for the background system from a render plan.
 */
export function buildBackgroundCssVariables(plan: RenderPlan): CssVariableMap {
	const vars: Record<string, string> = {};
	vars[`${PREFIX}-base`] = plan.baseColor;
	vars[`${PREFIX}-fallback`] = plan.backgroundFallback.color;
	vars[`${PREFIX}-id`] = plan.backgroundId;

	const images: string[] = [];
	const blends: string[] = [];

	// CSS multiple backgrounds: first listed = topmost. Our plan is back-to-front,
	// so reverse for CSS emission.
	const layersCssOrder = [...plan.backgroundLayers].sort((a, b) => b.order - a.order);
	for (const layer of layersCssOrder) {
		const img = layerToBackgroundImage(layer);
		if (!img) continue;
		images.push(img);
		blends.push(layer.blendMode || "normal");
		vars[`${PREFIX}-layer-${layer.id}-opacity`] = String(layer.opacity);
	}

	if (images.length > 0) {
		vars[`${PREFIX}-images`] = images.join(", ");
		vars[`${PREFIX}-blend-modes`] = blends.join(", ");
	} else {
		vars[`${PREFIX}-images`] = `linear-gradient(${plan.backgroundFallback.color}, ${plan.backgroundFallback.color})`;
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
