import { describe, expect, it } from "vitest";
import { validatePaletteV2 } from "../src/core/palette";
import { validateBackgroundV1 } from "../src/core/background";
import { buildPaletteCssVariables, buildSemanticClassRules } from "../src/core/palette/engine";
import {
	buildBackgroundCssVariables,
	layerToBackgroundImage,
} from "../src/core/background/engine";
import { applyEffectBudget } from "../src/core/effects/runtime";
import { buildRenderPlan } from "../src/core/visualization";
import {
	buildScopedStylesheet,
	ESDS_ROOT_CLASS,
} from "../src/core/visualization/stylesheet";
import {
	createStyleSession,
	replacePalette,
	replaceBackground,
} from "../src/core/visualization/apply";
import { StylingController } from "../src/features/styling/styling-controller";
import {
	applyScopedStylesheet,
	clearScopedStyles,
	ESDS_OWNED_ATTR,
} from "../src/platform/obsidian/styles/style-injector";
import { semanticClassIds } from "../src/core/semantic-classes/ids";
import aligned from "./fixtures/palettes/valid-palette-v2-stage2-ids.json";
import validMulti from "./fixtures/backgrounds/valid-background-multi-layer.json";
import type { PlannedBackgroundLayer } from "../src/core/visualization/types";

function planFromFixtures() {
	const p = validatePaletteV2(aligned);
	const b = validateBackgroundV1(validMulti);
	expect(p.ok).toBe(true);
	expect(b.ok).toBe(true);
	return buildRenderPlan({
		palette: { id: p.value!.id, semanticRoles: p.value!.semanticRoles },
		background: {
			id: b.value!.id,
			baseColor: b.value!.baseColor,
			composition: b.value!.composition,
			fallback: b.value!.fallback,
		},
	});
}

describe("Palette Engine", () => {
	it("emits --esds-role-* variables for all Stage-2 IDs", () => {
		const plan = planFromFixtures();
		const vars = buildPaletteCssVariables(plan);
		for (const id of semanticClassIds) {
			expect(vars[`--esds-role-${id}-color`]).toMatch(/^#/);
		}
		expect(vars["--esds-palette-id"]).toBe(aligned.id);
	});

	it("emits scoped semantic class rules only under scope", () => {
		const css = buildSemanticClassRules(".esds-root");
		expect(css).toContain(".esds-root .st-le{");
		expect(css).not.toContain("body ");
		expect(css).not.toContain("!important");
	});
});

describe("Background Engine", () => {
	it("emits base/fallback variables and images", () => {
		const plan = planFromFixtures();
		const vars = buildBackgroundCssVariables(plan);
		expect(vars["--esds-bg-base"]).toBe(validMulti.baseColor);
		expect(vars["--esds-bg-fallback"]).toBe(validMulti.fallback.color);
		expect(vars["--esds-bg-images"]).toBeTruthy();
	});

	it("converts solid layers to gradient fragments", () => {
		const layer: PlannedBackgroundLayer = {
			id: "x",
			providerId: "esds.core",
			effectType: "solid",
			params: { color: "#112233" },
			opacity: 1,
			blendMode: "normal",
			order: 0,
			priority: 100,
			status: "applied",
		};
		expect(layerToBackgroundImage(layer)).toContain("#112233");
	});
});

describe("Background gradient primitives", () => {
	it("renders conic and repeating-conic gradients with normalized position", () => {
		const conic: PlannedBackgroundLayer = {
			id: "conic-test",
			providerId: "esds.core",
			effectType: "conic",
			params: {
				fromAngleDeg: 45,
				position: { x: 0.5, y: 0.25 },
				stops: [
					{ color: "#112233", position: 0 },
					{ color: "#AABBCC", position: 1 },
				],
			},
			opacity: 1,
			blendMode: "normal",
			order: 0,
			priority: 1,
			status: "applied",
		};
		expect(layerToBackgroundImage(conic)).toBe(
			"conic-gradient(from 45deg at 50% 25%, #112233 0%, #AABBCC 100%)",
		);
		expect(layerToBackgroundImage({ ...conic, effectType: "repeating-conic" })).toContain(
			"repeating-conic-gradient(from 45deg at 50% 25%",
		);
	});

	it("applies layer opacity to solid and gradient stop colours", () => {
		const solid: PlannedBackgroundLayer = {
			id: "solid-opacity",
			providerId: "esds.core",
			effectType: "solid",
			params: { color: "#112233" },
			opacity: 0.5,
			blendMode: "normal",
			order: 0,
			priority: 1,
			status: "applied",
		};
		expect(layerToBackgroundImage(solid)).toBe(
			"linear-gradient(rgba(17, 34, 51, 0.5), rgba(17, 34, 51, 0.5))",
		);
		const linear: PlannedBackgroundLayer = {
			...solid,
			id: "linear-opacity",
			effectType: "linear",
			params: { angleDeg: 90, stops: [{ color: "#FFFFFF", position: 0.5 }] },
		};
		expect(layerToBackgroundImage(linear)).toContain("rgba(255, 255, 255, 0.5) 50%");
	});

	it("rejects malformed stops instead of emitting unsafe CSS", () => {
		const malformed: PlannedBackgroundLayer = {
			id: "bad-stop",
			providerId: "esds.core",
			effectType: "conic",
			params: { stops: [{ color: "url(https://example.com)", position: 0 }] },
			opacity: 1,
			blendMode: "normal",
			order: 0,
			priority: 1,
			status: "applied",
		};
		expect(layerToBackgroundImage(malformed)).toBeNull();
	});
});

describe("Effect budget", () => {
	it("keeps highest priority layers within max", () => {
		const layers: PlannedBackgroundLayer[] = [1, 2, 3, 4].map((n) => ({
			id: `l${n}`,
			providerId: "esds.core",
			effectType: "solid",
			params: { color: "#000000" },
			opacity: 1,
			blendMode: "normal",
			order: n,
			priority: n * 10,
			status: "applied" as const,
		}));
		const { kept, dropped } = applyEffectBudget(layers, { maxLayers: 2, minPriority: 0 });
		expect(kept).toHaveLength(2);
		expect(dropped).toHaveLength(2);
		expect(kept.map((l) => l.id).sort()).toEqual(["l3", "l4"]);
	});
});

describe("Style session & controller", () => {
	it("creates a session with stylesheet containing namespace", () => {
		const result = createStyleSession({ palette: aligned, background: validMulti });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.stylesheet).toContain("--esds-");
		expect(result.session.stylesheet).toContain(`.${ESDS_ROOT_CLASS}`);
		expect(result.session.ownedVariables.length).toBeGreaterThan(0);
	});

	it("supports independent palette and background replacement", () => {
		const a = createStyleSession({ palette: aligned, background: validMulti });
		expect(a.ok).toBe(true);
		if (!a.ok) return;
		const bgOnly = replaceBackground(aligned, validMulti);
		expect(bgOnly.ok).toBe(true);
		const palOnly = replacePalette(validMulti, aligned);
		expect(palOnly.ok).toBe(true);
	});

	it("controller activates and switches independently", () => {
		const ctrl = new StylingController();
		expect(ctrl.activate(aligned, validMulti)).toBe(true);
		expect(ctrl.getState().session).not.toBeNull();
		expect(ctrl.setPalette(aligned)).toBe(true);
		expect(ctrl.setBackground(validMulti)).toBe(true);
		ctrl.deactivate();
		expect(ctrl.getState().session).toBeNull();
	});

	it("rejects invalid palette without destroying prior API contract", () => {
		const ctrl = new StylingController();
		expect(ctrl.activate({ schemaVersion: "9.9" }, validMulti)).toBe(false);
		expect(ctrl.getState().session).toBeNull();
		expect(ctrl.getState().diagnostics.length).toBeGreaterThan(0);
	});
});

describe("Style injector (mock DOM)", () => {
	type MockEl = {
		classList: { add(t: string): void; remove(t: string): void };
		setAttribute(n: string, v: string): void;
		removeAttribute(n: string): void;
		getAttribute(n: string): string | null;
		querySelector(s: string): MockEl | null;
		appendChild(c: MockEl): MockEl;
		textContent: string | null;
		style: { removeProperty(n: string): void };
		_classes: Set<string>;
		_attrs: Map<string, string>;
	};
	function mockRoot(): MockEl {
		const attrs = new Map<string, string>();
		const classes = new Set<string>();
		let child: MockEl | null = null;
		const el: MockEl = {
			classList: {
				add: (t: string) => {
					classes.add(t);
				},
				remove: (t: string) => {
					classes.delete(t);
				},
			},
			setAttribute: (n: string, v: string) => {
				attrs.set(n, v);
			},
			removeAttribute: (n: string) => {
				attrs.delete(n);
			},
			getAttribute: (n: string) => attrs.get(n) ?? null,
			querySelector: (_s: string) => child,
			appendChild: (c: MockEl) => {
				child = c;
				return c;
			},
			textContent: "",
			style: {
				removeProperty: (_n: string) => undefined,
			},
			_classes: classes,
			_attrs: attrs,
		};
		return el;
	}

	it("applies and clears owned markers", () => {
		const root = mockRoot();
		const doc = {
			createElement: (_t: string) => mockRoot(),
		};
		const session = createStyleSession({ palette: aligned, background: validMulti });
		expect(session.ok).toBe(true);
		if (!session.ok) return;
		applyScopedStylesheet(
			root,
			doc,
			session.session.stylesheet,
			session.session.ownedVariables,
		);
		expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(true);
		expect(root._attrs.get(ESDS_OWNED_ATTR)).toBe("1");
		clearScopedStyles(root);
		expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(false);
		expect(root._attrs.get(ESDS_OWNED_ATTR)).toBeUndefined();
	});
});

describe("Scoped stylesheet safety", () => {
	it("does not emit global body/html selectors or !important", () => {
		const plan = planFromFixtures();
		const css = buildScopedStylesheet(plan);
		expect(css).not.toMatch(/(^|})body[^{]*{/);
		expect(css).not.toMatch(/(^|})html[^{]*{/);
		expect(css).not.toContain("!important");
		expect(css).not.toContain("<script");
	});
});
