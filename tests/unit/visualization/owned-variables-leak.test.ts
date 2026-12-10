import { describe, expect, it } from "vitest";
import { createStyleSession } from "../../../src/core/visualization/apply";
import { buildRenderPlan } from "../../../src/core/visualization/build-render-plan";
import {
	buildScopedStylesheet,
	listOwnedCssVariableNames,
} from "../../../src/core/visualization/stylesheet";
import type { RenderPlan } from "../../../src/core/visualization/types";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

function fullPalette(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: "p-leak",
		name: "Leak Regression",
		paletteVersion: "1",
		semanticRoles: Object.fromEntries(semanticClassIds.map((id) => [id, { color: "#112233" }])),
		typography: { bodySize: 16 },
		surfaces: { default: "#101010" },
		borders: { color: "#202020" },
		spacing: { block: 24 },
		structural: { h1Size: 32, h2Size: 28 },
		code: { background: "#111111", color: "#eeeeee", fontFamily: "monospace" },
		mermaid: { background: "#0a0a12", color: "#ccddee" },
		...extra,
	};
}

const VAR_RE = /--esds-[a-z0-9-]+:/g;

function collectUsedVariables(css: string): string[] {
	return [...new Set(css.match(VAR_RE) ?? [])].map((v) => v.slice(0, -1));
}

describe("P1-H: owned-variables cleanup covers every emitted variable", () => {
	it("emitted :root variables are a subset of listOwnedCssVariableNames", () => {
		const result = createStyleSession({ palette: fullPalette() });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const used = collectUsedVariables(result.session.stylesheet);
		const owned = new Set(result.session.ownedVariables);
		const unowned = used.filter((v) => !owned.has(v));
		expect(unowned).toEqual([]);
	});

	it("structural, code and mermaid tokens reach the session stylesheet", () => {
		const result = createStyleSession({ palette: fullPalette() });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.stylesheet).toContain("--esds-heading-h1-size:32px");
		expect(result.session.stylesheet).toContain("--esds-code-bg:#111111");
		expect(result.session.stylesheet).toContain("--esds-mermaid-bg:#0a0a12");
		expect(result.session.ownedVariables).toContain("--esds-heading-h1-size");
		expect(result.session.ownedVariables).toContain("--esds-code-bg");
		expect(result.session.ownedVariables).toContain("--esds-mermaid-bg");
	});

	it("pure builder path stays consistent between emitter and owned list", () => {
		const plan: RenderPlan = buildRenderPlan({
			palette: fullPalette() as never,
		});
		const css = buildScopedStylesheet(plan, ".esds-root");
		const used = collectUsedVariables(css);
		const owned = new Set(listOwnedCssVariableNames(plan));
		expect(used.filter((v) => !owned.has(v))).toEqual([]);
	});
});
