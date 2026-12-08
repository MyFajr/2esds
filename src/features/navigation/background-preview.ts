/**
 * Shared pure path: BackgroundRecord → production engine CSS variables for preview.
 * No note mutation; preview-only DOM style application.
 */
import { buildBackgroundCssVariables, layerToBackgroundImage } from "../../core/background/engine";
import type { BackgroundV1, LayerDescriptor } from "../../core/background/types";
import { buildRenderPlan } from "../../core/visualization/build-render-plan";
import type { PlannedBackgroundLayer, RenderPlan } from "../../core/visualization/types";
import type { BackgroundRecord } from "../persistence/types";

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
		effectType: layer.effectType || "solid",
		params:
			layer.effectType === "solid" || !layer.effectType
				? { color: baseColor }
				: {
						angleDeg: 145,
						stops: [
							{ color: baseColor, position: 0 },
							{ color: "rgba(178,75,255,0.35)", position: 1 },
						],
					},
		opacity: layer.opacity,
		blendMode: "normal",
		order: layer.order ?? index,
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
}

export function layerImagePreview(layer: PlannedBackgroundLayer): string | null {
	return layerToBackgroundImage(layer);
}

export type { BackgroundV1 };
