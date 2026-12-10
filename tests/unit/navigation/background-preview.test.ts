import { describe, expect, it } from "vitest";
import {
	backgroundRecordToPlan,
	applyBackgroundPreviewStyles,
} from "../../../src/features/navigation/background-preview";
import type { BackgroundRecord } from "../../../src/features/persistence/types";

function sampleBg(overrides: Partial<BackgroundRecord> = {}): BackgroundRecord {
	return {
		id: "bg-1",
		kind: "background",
		name: "Test BG",
		categoryId: null,
		schemaVersion: 1,
		revision: 1,
		createdAt: 1,
		updatedAt: 1,
		favorite: false,
		trashedAt: null,
		notes: "",
		baseColor: "#112233",
		layers: [
			{ id: "l1", effectType: "linear", opacity: 0.8, order: 0 },
			{ id: "l2", effectType: "solid", opacity: 1, order: 1 },
		],
		tags: [],
		...overrides,
	};
}

describe("background preview engine path", () => {
	it("builds a render plan with layers from simplified record", () => {
		const plan = backgroundRecordToPlan(sampleBg());
		expect(plan.backgroundId).toBe("bg-1");
		expect(plan.baseColor).toBe("#112233");
		expect(plan.backgroundLayers.length).toBeGreaterThan(0);
	});

	it("applies CSS variables from production engine onto host", () => {
		const props: Record<string, string> = {};
		const classes: string[] = [];
		const attrs: Record<string, string> = {};
		const host = {
			style: {
				setProperty(k: string, v: string) {
					props[k] = v;
				},
			},
			classList: {
				add(c: string) {
					classes.push(c);
				},
			},
			setAttribute(k: string, v: string) {
				attrs[k] = v;
			},
		} as unknown as HTMLElement;
		applyBackgroundPreviewStyles(host, sampleBg());
		expect(props["--esds-bg-base"] || props["--esds-bg-fallback"]).toBeTruthy();
		expect(classes).toContain("esds-bg-preview-host");
		expect(attrs["data-esds-bg-layers"]).toBeTruthy();
	});
});

it("does not invent gradient stops for legacy layers without payload", () => {
	const plan = backgroundRecordToPlan(sampleBg());
	for (const layer of plan.backgroundLayers) {
		expect(layer.effectType).toBe("solid");
		const color = layer.params["color"];
		expect(color).toBe("#112233");
	}
});
