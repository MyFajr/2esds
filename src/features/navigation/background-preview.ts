/**
 * Shared pure path: BackgroundRecord → production engine CSS variables for preview.
 * No note mutation; preview-only DOM style application.
 * Legacy layers without payload must not invent gradient geometry or colours.
 */
import { buildBackgroundCssVariables, layerToBackgroundImage } from "../../core/background/engine";
import type { BackgroundV1, LayerDescriptor } from "../../core/background/types";
import { buildRenderPlan } from "../../core/visualization/build-render-plan";
import type { PlannedBackgroundLayer, RenderPlan } from "../../core/visualization/types";
import type { BackgroundRecord } from "../persistence/types";

/**
 * When only the simplified library form exists (id/type/opacity/order),
 * emit solid layers using the stored baseColor. Never invent stops, angles
 * or blend modes that are not present on the record.
 */
function simplifiedLayersToDescriptors(
	layers: BackgroundRecord["layers"],
	baseColor: string,
): LayerDescriptor[] {
	if (layers.length === 0) {
		return [
			{
				id: "base",
				providerId: "esds.core",
				effectType: "solid",
				params: { color: baseColor },
				opacity: 1,
				blendMode: "normal",
				order: 0,
				priority: 0,
			},
		];
	}
	return layers.map((layer, index) => ({
		id: layer.id,
		providerId: "esds.core",
		// Gradient effect types without stored params are not reconstructible —
		// fall back to solid baseColor (honest degradation, not fabricated art).
		effectType: "solid",
		params: { color: baseColor },
		opacity: Number.isFinite(layer.opacity) ? layer.opacity : 1,
		blendMode: "normal",
		order: typeof layer.order === "number" ? layer.order : index,
		priority: index,
	}));
}

export function backgroundRecordToPlan(record: BackgroundRecord): RenderPlan {
	const payload = record.payload;
	if (payload && payload.type === "esds-background") {
		return buildRenderPlan({
			background: {
				id: payload.id || record.id,
				baseColor: payload.baseColor || record.baseColor,
				composition: payload.composition,
				fallback: payload.fallback ?? { type: "solid", color: record.baseColor },
			},
		});
	}
	const layers = simplifiedLayersToDescriptors(record.layers, record.baseColor);
	return buildRenderPlan({
		background: {
			id: record.id,
			baseColor: record.baseColor,
			composition: { layers },
			fallback: { type: "solid", color: record.baseColor },
		},
	});
}

/** Apply production engine CSS variables onto a preview host element. */
export function applyBackgroundPreviewStyles(host: HTMLElement, record: BackgroundRecord): void {
	const plan = backgroundRecordToPlan(record);
	const vars = buildBackgroundCssVariables(plan);
	for (const [key, value] of Object.entries(vars)) {
		host.style.setProperty(key, value);
	}
	host.classList.add("esds-bg-preview-host");
	host.setAttribute("data-esds-bg-layers", String(plan.backgroundLayers.length));
	host.setAttribute(
		"data-esds-bg-source",
		record.payload?.type === "esds-background" ? "payload" : "legacy-solid",
	);
}

export function layerImagePreview(layer: PlannedBackgroundLayer): string | null {
	return layerToBackgroundImage(layer);
}

export type { BackgroundV1 };
