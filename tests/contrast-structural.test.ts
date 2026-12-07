import { describe, expect, it } from "vitest";
import {
	contrastRatio,
	classifyContrast,
	auditSemanticContrast,
	parseHexColor,
} from "../src/core/palette/contrast";
import {
	buildStructuralCssVariables,
	buildStructuralClassRules,
} from "../src/core/palette/structural";
import { ESDS_ROOT_CLASS } from "../src/core/visualization/stylesheet";
import { createStyleSession } from "../src/core/visualization/apply";
import { resolveReadingViewStyleRoot } from "../src/platform/obsidian/reading-view/reading-view-adapter";
import { createLivePreviewExtensions } from "../src/platform/obsidian/live-preview/live-preview-adapter";
import {
	applyScopedStylesheet,
	clearScopedStyles,
} from "../src/platform/obsidian/styles/style-injector";
import aligned from "./fixtures/palettes/valid-palette-v2-stage2-ids.json";
import validMulti from "./fixtures/backgrounds/valid-background-multi-layer.json";

describe("WCAG contrast", () => {
	it("parses hex colours", () => {
		expect(parseHexColor("#fff")).toEqual({ r: 255, g: 255, b: 255 });
		expect(parseHexColor("#000000")).toEqual({ r: 0, g: 0, b: 0 });
		expect(parseHexColor("nope")).toBeNull();
	});

	it("black on white exceeds 4.5:1", () => {
		const ratio = contrastRatio("#000000", "#ffffff");
		expect(ratio).not.toBeNull();
		expect(ratio!).toBeGreaterThan(4.5);
		expect(classifyContrast("#000000", "#ffffff").passes).toBe(true);
	});

	it("light gray on white fails AA normal", () => {
		const result = classifyContrast("#cccccc", "#ffffff");
		expect(result.passes).toBe(false);
		expect(result.level).toBe("fail");
	});

	it("audits semantic roles against background", () => {
		const roles = {
			"st-le": { color: "#000000" },
			"st-fo": { color: "#eeeeee" },
		};
		const audit = auditSemanticContrast(roles, "#ffffff");
		expect(audit.passCount).toBe(1);
		expect(audit.issues.some((i) => i.classId === "st-fo")).toBe(true);
	});
});

describe("Structural CSS slots", () => {
	it("emits scoped heading/code/table rules without global selectors or table fills", () => {
		const css = buildStructuralClassRules(".esds-root");
		expect(css).toContain(".esds-root h1{");
		expect(css).toContain(".esds-root code{");
		expect(css).toContain(".esds-root th,.esds-root td{");
		const tableRule = css.match(/\.esds-root th,\.esds-root td\{([^}]*)\}/)?.[1] ?? "";
		expect(tableRule).toContain("border-color:");
		expect(tableRule).not.toMatch(/background(?:-color)?\s*:/);
		expect(css).not.toContain(".esds-root .callout{");
		expect(css).not.toMatch(/(^|})h1{/);
		expect(css).not.toContain("!important");
	});

	it("maps typography tokens to variables", () => {
		const vars = buildStructuralCssVariables({
			typography: { bodySize: 16, headingWeight: 700 },
			borders: { color: "#333333", radius: 4 },
		});
		expect(vars["--esds-type-body-size"]).toBe("16px");
		expect(vars["--esds-type-heading-weight"]).toBe("700");
		expect(vars["--esds-border-color"]).toBe("#333333");
	});

	it("includes structural rules in full stylesheet", () => {
		const session = createStyleSession({ palette: aligned, background: validMulti });
		expect(session.ok).toBe(true);
		if (!session.ok) return;
		expect(session.session.stylesheet).toContain(" h1{");
		expect(session.session.stylesheet).toContain(`.${ESDS_ROOT_CLASS}`);
	});
});

describe("Reading View root resolution", () => {
	it("exports resolveReadingViewStyleRoot function", () => {
		expect(typeof resolveReadingViewStyleRoot).toBe("function");
	});
});

describe("Live Preview ADR-004 decorations", () => {
	it("creates a semantic CM6 decoration extension", () => {
		const extensions = createLivePreviewExtensions();
		expect(extensions).toHaveLength(1);
		expect(typeof extensions[0]).toBe("object");
	});
});

describe("Idempotent style injection", () => {
	type MockEl = {
		classList: { add(t: string): void; remove(t: string): void };
		setAttribute(n: string, v: string): void;
		removeAttribute(n: string): void;
		getAttribute(n: string): string | null;
		querySelector(s: string): MockEl | null;
		appendChild(c: MockEl): MockEl;
		textContent: string | null;
		style: { removeProperty(n: string): void };
	};

	function mockRoot(): MockEl {
		const attrs = new Map<string, string>();
		const classes = new Set<string>();
		let child: MockEl | null = null;
		const el: MockEl = {
			classList: {
				add: (t) => {
					classes.add(t);
				},
				remove: (t) => {
					classes.delete(t);
				},
			},
			setAttribute: (n, v) => {
				attrs.set(n, v);
			},
			removeAttribute: (n) => {
				attrs.delete(n);
			},
			getAttribute: (n) => attrs.get(n) ?? null,
			querySelector: () => child,
			appendChild: (c) => {
				child = c;
				return c;
			},
			textContent: "",
			style: { removeProperty: () => undefined },
		};
		return el;
	}

	it("re-apply replaces stylesheet without stacking style tags", () => {
		const root = mockRoot();
		const created: MockEl[] = [];
		const doc = {
			createElement: () => {
				const el = mockRoot();
				created.push(el);
				return el;
			},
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
		applyScopedStylesheet(
			root,
			doc,
			session.session.stylesheet + "/*2*/",
			session.session.ownedVariables,
		);
		// Second apply should reuse existing style element via querySelector
		expect(created.length).toBe(1);
		expect(created[0]?.textContent).toContain("/*2*/");
		clearScopedStyles(root);
		expect(created[0]?.textContent).toBe("");
	});
});

describe("Markdown immutability (pipeline contract)", () => {
	it("style session APIs do not expose note-mutation methods", () => {
		const session = createStyleSession({ palette: aligned, background: validMulti });
		expect(session.ok).toBe(true);
		if (!session.ok) return;
		const keys = Object.keys(session.session);
		expect(keys).not.toContain("write");
		expect(keys).not.toContain("modify");
		expect(keys).not.toContain("editor");
		// Stylesheet is data only
		expect(typeof session.session.stylesheet).toBe("string");
	});
});
