import { describe, expect, it } from "vitest";
import { buildRenderPlan } from "../../../src/core/visualization/build-render-plan";
import {
	buildCalloutStyles,
	isSupportedCalloutType,
	CALLOUT_FAMILIES,
} from "../../../src/core/visualization/callout-styles";
import { parseCalloutContract } from "../../../src/core/visualization/callout-contract";
import {
	calloutLucideIdAllowlist,
	isSupportedLucideIconId,
} from "../../../src/core/visualization/callout-icons";
import {
	buildCalloutPreviews,
	buildCalloutPreview,
} from "../../../src/core/visualization/callout-preview";

const STYLES = {
	"st-da": { classId: "st-da" as const, color: "#ff465a" },
	"st-im": { classId: "st-im" as const, color: "#3b82f6" },
	"st-no": { classId: "st-no" as const, color: "#94a3b8" },
};

describe("P0-A: case-insensitive alias matching", () => {
	it("matches data-callout values case-insensitively", () => {
		expect(isSupportedCalloutType("NOTE")).toBe(true);
		expect(isSupportedCalloutType("Warning")).toBe(true);
		expect(isSupportedCalloutType("FAILURE")).toBe(true);
		expect(isSupportedCalloutType("custom-foo")).toBe(false);
	});

	it("emits CSS Selectors L4 case-insensitive attribute flags", () => {
		const css = buildCalloutStyles(".esds-root", { semanticStyles: STYLES });
		expect(css).toContain('[data-callout="note" i]');
	});
});

describe("P0-A: unknown custom callouts are never restyled", () => {
	it("emits no rules for unknown data-callout values", () => {
		const css = buildCalloutStyles(".esds-root", { semanticStyles: STYLES });
		expect(css).not.toContain('data-callout="custom-foo"');
		expect(css).not.toContain('data-callout="mynote"');
	});
});

describe("P0-A: defaults + partial per-family overrides", () => {
	it("applies defaults to all 12 families and lets a family override", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: { color: "#123456", radius: { px: 12 } },
				families: { note: { color: "#abcdef" } },
			},
		});
		expect(css.match(/--callout-color:18, 52, 86/g)?.length).toBe(11);
		expect(css).toContain('[data-callout="note" i]){--callout-color:171, 205, 239;');
		expect(css).toContain("border-radius:12px;");
	});

	it("keeps the legacy flat family entry form working", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: { danger: { color: "#112233" } },
		});
		expect(css).toContain("--callout-color:17, 34, 51;");
	});
});

describe("P0-A: independent roles", () => {
	it("renders accent, title, body, icon, border and link roles independently", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						color: "#ff465a",
						titleColor: "#00ff00",
						bodyColor: "#e0e0e0",
						linkColor: "#40c4ff",
						icon: { color: "#ffffff", sizePx: 20, opacity: 0.9 },
					},
				},
			},
		});
		expect(css).toContain('[data-callout="note" i]){--callout-color:255, 70, 90;');
		expect(css).toContain(".callout-title{color:#00ff00;");
		expect(css).toContain(".callout-content{color:#e0e0e0;");
		expect(css).toContain(".callout-content a{color:#40c4ff;}");
		expect(css).toContain(".callout-icon{color:#ffffff;width:20px;height:20px;opacity:0.9;}");
	});

	it("renders optional header/content surfaces with separator", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						headerSurface: { type: "solid", color: "#111111" },
						contentSurface: { type: "alpha", color: "#222222", alpha: 0.5 },
						separatorColor: "#333333",
					},
				},
			},
		});
		expect(css).toContain(
			".callout-title{color:rgb(148, 163, 184);font-weight:600;background:#111111;border-block-end:1px solid #333333;}",
		);
		expect(css).toContain(".callout-content{color:inherit;background:rgba(34, 34, 34, 0.5);");
	});
});

describe("P0-A: border contract", () => {
	const base = { semanticStyles: STYLES };

	it("mode none removes the border", () => {
		const css = buildCalloutStyles(".esds-root", {
			...base,
			callouts: { families: { note: { border: { mode: "none" } } } },
		});
		expect(css).toContain("border:none;");
	});

	it("mode all supports width, style, color and opacity", () => {
		const css = buildCalloutStyles(".esds-root", {
			...base,
			callouts: {
				families: {
					note: {
						border: {
							mode: "all",
							widthPx: 3,
							style: "dashed",
							color: "#112233",
							opacity: 0.6,
						},
					},
				},
			},
		});
		expect(css).toContain("border:3px dashed rgba(17, 34, 51, 0.6);");
	});

	it("mode logical emits only the requested inline sides (RTL-safe)", () => {
		const css = buildCalloutStyles(".esds-root", {
			...base,
			callouts: {
				families: {
					note: { border: { mode: "logical", start: true, end: false, widthPx: 4 } },
				},
			},
		});
		expect(css).toContain("border-inline-start:4px solid rgb(148, 163, 184);");
		expect(css).not.toContain("border-inline-end:4px");
	});
});

describe("P0-A: radius corners", () => {
	it("emits four-corner radius from explicit corners", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						radius: { topLeftPx: 2, topRightPx: 4, bottomRightPx: 6, bottomLeftPx: 8 },
					},
				},
			},
		});
		expect(css).toContain("border-radius:2px 4px 6px 8px;");
	});
});

describe("P0-A: surfaces", () => {
	it("transparent, solid and alpha surfaces", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: { surface: { type: "transparent" } },
					info: { surface: { type: "solid", color: "#101010" } },
					tip: { surface: { type: "alpha", color: "#203040", alpha: 0.3 } },
				},
			},
		});
		expect(css).toContain("background:transparent;");
		expect(css).toContain("--callout-color:59, 130, 246;background:#101010;");
		expect(css).toContain("background:rgba(32, 48, 64, 0.3);");
	});

	it("gradient surfaces carry the mandatory solid fallback first", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						surface: {
							type: "gradient",
							angleDeg: 90,
							stops: [
								{ color: "#ff0000", positionPct: 0 },
								{ color: "#0000ff", positionPct: 100 },
							],
							fallback: "#101010",
						},
					},
				},
			},
		});
		expect(css).toContain(
			"background:#101010;background:linear-gradient(90deg, rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%);",
		);
	});

	it("gradient without fallback is rejected with a diagnostic and never emitted", () => {
		const parsed = parseCalloutContract({
			families: {
				note: {
					surface: {
						type: "gradient",
						angleDeg: 90,
						stops: [{ color: "#ff0000" }, { color: "#0000ff" }],
					},
				},
			},
		});
		expect(
			parsed.issues.some(
				(i) => i.code === "CALLOUT_INVALID_COLOR" && i.path.includes("fallback"),
			),
		).toBe(true);
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						surface: {
							type: "gradient",
							angleDeg: 90,
							stops: [{ color: "#ff0000" }, { color: "#0000ff" }],
						},
					},
				},
			},
		});
		expect(css).not.toContain("linear-gradient");
	});
});

describe("P0-A: structured shadows/glow only", () => {
	it("emits box-shadow from structured params", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						shadow: {
							offsetX: 2,
							offsetY: 4,
							blurPx: 8,
							spreadPx: 1,
							color: "#000000",
							inset: true,
						},
						glow: { blurPx: 12, color: "#ff465a", opacity: 0.4 },
					},
				},
			},
		});
		expect(css).toContain(
			"box-shadow:inset 2px 4px 8px 1px rgb(0, 0, 0),0 0 12px rgba(255, 70, 90, 0.4);",
		);
	});

	it("rejects non-structured shadow payloads with a diagnostic", () => {
		const parsed = parseCalloutContract({
			families: { note: { shadow: "0 0 4px red" as unknown as Record<string, unknown> } },
		});
		expect(parsed.issues.some((i) => i.code === "CALLOUT_INVALID_SHADOW")).toBe(true);
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: { shadow: "url(https://evil)" as unknown as Record<string, unknown> },
				},
			},
		});
		expect(css).not.toContain("url(");
	});
});

describe("P0-A: typography and spacing", () => {
	it("emits title weight/size, body size, padding and gaps", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						typography: { titleWeight: 700, titleSizePx: 20, bodySizePx: 15 },
						spacing: {
							paddingXPx: 24,
							paddingYPx: 18,
							titleGapPx: 6,
							contentTopGapPx: 4,
						},
					},
				},
			},
		});
		expect(css).toContain(
			".callout-title{color:rgb(148, 163, 184);font-weight:700;font-size:20px;gap:6px;",
		);
		expect(css).toContain(
			".callout-content{color:inherit;font-size:15px;margin-block-start:4px;}",
		);
		expect(css).toContain("padding-inline:24px;padding-block:18px;");
	});
});

describe("P0-A: icon tokens", () => {
	it("hide/show, color, size, opacity and validated Lucide ID replacement", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: { icon: { hidden: true } },
					info: { icon: { lucideId: "lightbulb" } },
				},
			},
		});
		expect(css).toContain(
			'[data-callout="note" i]) .callout-title .callout-icon{display:none;}',
		);
		expect(css).toContain("--callout-icon:lightbulb;");
	});

	it("rejects HTML/SVG and non-allowlisted IDs with a diagnostic", () => {
		const parsed = parseCalloutContract({
			families: { note: { icon: { lucideId: "<svg onload=alert(1)>" } } },
		});
		expect(parsed.issues.some((i) => i.code === "CALLOUT_INVALID_LUCIDE_ID")).toBe(true);
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: { families: { note: { icon: { lucideId: "not-a-real-icon" } } } },
		});
		expect(css).not.toContain("--callout-icon:not-a-real-icon");
	});

	it("allowlist contains only built-in Lucide IDs", () => {
		expect(isSupportedLucideIconId("lightbulb")).toBe(true);
		expect(calloutLucideIdAllowlist().length).toBeGreaterThan(10);
		for (const id of calloutLucideIdAllowlist()) {
			expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
		}
	});
});

describe("P0-A: states, nested, RTL, narrow, wrapping, reduced motion", () => {
	const css = buildCalloutStyles(".esds-root", { semanticStyles: STYLES });

	it("focus-visible and hover states are scoped and additive", () => {
		expect(css).toContain(
			":focus-visible{outline:2px solid rgb(255, 70, 90);outline-offset:2px;}",
		);
		expect(css).toContain(":hover{border-color:rgb(255, 70, 90);}");
	});

	it("nested levels are distinguished without merging surfaces", () => {
		expect(css).toContain(
			".esds-root .callout .callout{margin-block:0.5rem;margin-block-end:0.25rem;background-clip:padding-box;}",
		);
	});

	it("RTL-safe logical properties are used for block margins", () => {
		expect(css).toContain("margin-block:0.5rem;");
		expect(css).toContain("margin-block-end:0.35rem;");
	});

	it("narrow width media query and wrapping are handled", () => {
		expect(css).toContain(
			"@media (max-width:480px){.esds-root .callout{max-width:100%;padding:0.5rem 0.75rem;}}",
		);
		expect(css).toContain("overflow-wrap:anywhere;");
		expect(css).toContain("min-width:0;");
	});

	it("no transitions or animations: native reduced-motion contract stays authoritative", () => {
		expect(css).not.toContain("transition:");
		expect(css).not.toContain("animation:");
		expect(css).not.toContain("@keyframes");
	});

	it("collapsed fold is not duplicated", () => {
		expect(css).not.toContain("is-collapsed");
	});
});

describe("P0-A: contract diagnostics", () => {
	it("unknown family keys are ignored with a warning", () => {
		const parsed = parseCalloutContract({ notAFamily: { color: "#123456" } });
		expect(parsed.issues.some((i) => i.code === "CALLOUT_UNKNOWN_FAMILY")).toBe(true);
	});

	it("invalid colors are ignored with a warning and never emitted", () => {
		const parsed = parseCalloutContract({
			families: { note: { color: "expression(alert(1))" } },
		});
		expect(parsed.issues.some((i) => i.code === "CALLOUT_INVALID_COLOR")).toBe(true);
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: { families: { note: { color: "expression(alert(1))" } } },
		});
		expect(css).not.toContain("expression(");
	});

	it("plan diagnostics include callout contract issues", () => {
		const plan = buildRenderPlan({
			palette: {
				id: "p",
				semanticRoles: { "st-da": { color: "#ff465a" } },
				callouts: { unknownFamily: { color: "#123456" } },
			},
		});
		expect(plan.diagnostics.some((d) => d.code === "CALLOUT_UNKNOWN_FAMILY")).toBe(true);
	});
});

describe("P0-A: contrast diagnostics", () => {
	it("flags low-contrast title over a solid surface", () => {
		const plan = buildRenderPlan({
			palette: {
				id: "p",
				semanticRoles: { "st-da": { color: "#ff465a" } },
				callouts: {
					families: {
						note: {
							color: "#888888",
							surface: { type: "solid", color: "#888888" },
							titleColor: "#888888",
						},
					},
				},
			},
		});
		expect(
			plan.diagnostics.some(
				(d) => d.code === "CALLOUT_CONTRAST_LOW" && d.path === "callouts.note.titleColor",
			),
		).toBe(true);
	});

	it("alpha surfaces evaluate the worst-case page bound before passing", () => {
		const planLow = buildRenderPlan({
			palette: {
				id: "p",
				semanticRoles: { "st-da": { color: "#ff465a" } },
				callouts: {
					families: {
						note: {
							color: "#dddddd",
							surface: { type: "alpha", color: "#dddddd", alpha: 1 },
						},
					},
				},
			},
		});
		expect(planLow.diagnostics.some((d) => d.code === "CALLOUT_CONTRAST_LOW")).toBe(true);
	});

	it("transparent surfaces without known page backgrounds produce UNKNOWN", () => {
		const plan = buildRenderPlan({
			palette: {
				id: "p",
				semanticRoles: { "st-da": { color: "#ff465a" } },
				callouts: {
					families: { note: { color: "#123456", surface: { type: "transparent" } } },
				},
			},
		});
		expect(
			plan.diagnostics.some(
				(d) =>
					d.code === "CALLOUT_CONTRAST_UNKNOWN" && d.path === "callouts.note.titleColor",
			),
		).toBe(true);
	});
});

describe("P0-A: preview for all 12 families", () => {
	it("builds previews covering header, body, link, icon, border, nested and collapsed", () => {
		const previews = buildCalloutPreviews();
		expect(previews.map((p) => p.family)).toEqual([...CALLOUT_FAMILIES]);
		for (const preview of previews) {
			expect(preview.html).toContain(`data-callout="${preview.family}"`);
			expect(preview.html).toContain("callout-title");
			expect(preview.html).toContain("callout-icon");
			expect(preview.html).toContain("<a href=");
			expect(preview.html).toContain('class="callout" data-callout=');
			expect(preview.html).toContain("is-collapsed");
		}
	});

	it("nested sample uses a sibling family", () => {
		const html = buildCalloutPreview("note");
		expect(html).toContain('data-callout="info"');
	});
});

describe("Cycle04 F01: extended geometry fields", () => {
	it("parses titleAlign and bodyLineHeight", () => {
		const { contract, issues } = parseCalloutContract({
			defaults: {
				typography: {
					titleAlign: "center",
					bodyLineHeight: 1.5,
					titleWeight: 600,
				},
			},
		});
		expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
		expect(contract.defaults.typography?.titleAlign).toBe("center");
		expect(contract.defaults.typography?.bodyLineHeight).toBe(1.5);
	});

	it("rejects invalid titleAlign", () => {
		const { issues } = parseCalloutContract({
			defaults: { typography: { titleAlign: "left" } },
		});
		expect(issues.some((i) => i.code === "CALLOUT_INVALID_ENUM")).toBe(true);
	});

	it("parses extended spacing fields", () => {
		const { contract } = parseCalloutContract({
			defaults: {
				spacing: {
					headerPaddingYPx: 8,
					contentPaddingYPx: 12,
					marginBlockPx: 16,
				},
			},
		});
		expect(contract.defaults.spacing?.headerPaddingYPx).toBe(8);
		expect(contract.defaults.spacing?.contentPaddingYPx).toBe(12);
		expect(contract.defaults.spacing?.marginBlockPx).toBe(16);
	});

	it("emits text-align, line-height and margin-block from new fields", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					typography: { titleAlign: "end", bodyLineHeight: 1.6 },
					spacing: { marginBlockPx: 10, contentPaddingYPx: 6 },
				},
			},
		});
		expect(css).toContain("text-align:end");
		expect(css).toContain("line-height:1.6");
		expect(css).toContain("margin-block:10px");
		expect(css).toContain("padding-block:6px");
	});
});

describe("Cycle04 F01: layout, independent section padding and partial merges", () => {
	it("parses max width, logical alignment and independent horizontal section padding", () => {
		const { contract, issues } = parseCalloutContract({
			families: {
				note: {
					layout: { maxWidthPx: 680, align: "center" },
					spacing: { headerPaddingXPx: 18, contentPaddingXPx: 24 },
				},
			},
		});
		expect(issues.filter((issue) => issue.severity === "error")).toHaveLength(0);
		const note = contract.families.note!;
		expect(note.layout).toEqual({ maxWidthPx: 680, align: "center" });
		expect(note.spacing?.headerPaddingXPx).toBe(18);
		expect(note.spacing?.contentPaddingXPx).toBe(24);
	});

	it("emits width constraints, safe alignment and independent horizontal padding", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				families: {
					note: {
						layout: { maxWidthPx: 680, align: "center" },
						spacing: { headerPaddingXPx: 18, contentPaddingXPx: 24 },
					},
				},
			},
		});
		expect(css).toContain("max-width:min(100%, 680px);");
		expect(css).toContain("margin-inline-start:auto;margin-inline-end:auto;");
		expect(css).toContain(".callout-title{");
		expect(css).toContain("padding-inline:18px;");
		expect(css).toContain(".callout-content{");
		expect(css).toContain("padding-inline:24px;");
	});

	it("deep-merges defaults and partial family overrides", () => {
		const parsed = parseCalloutContract({
			defaults: {
				spacing: { paddingXPx: 20, headerPaddingYPx: 8 },
				border: { mode: "sides", top: { widthPx: 2, color: "#112233" } },
			},
			families: {
				note: {
					spacing: { headerPaddingXPx: 12 },
					border: { mode: "sides", top: { style: "dashed" } },
				},
			},
		});
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					spacing: { paddingXPx: 20, headerPaddingYPx: 8 },
					border: { mode: "sides", top: { widthPx: 2, color: "#112233" } },
				},
				families: {
					note: {
						spacing: { headerPaddingXPx: 12 },
						border: { mode: "sides", top: { style: "dashed" } },
					},
				},
			},
		});
		expect(parsed.issues.filter((issue) => issue.severity === "error")).toHaveLength(0);
		expect(css).toContain("padding-inline:20px;");
		expect(css).toContain("padding-block:8px;");
		expect(css).toContain("padding-inline:12px;");
		expect(css).toContain("border-block-start:2px dashed rgb(17, 34, 51);");
	});

	it("rejects out-of-range max width and invalid alignment", () => {
		const { issues } = parseCalloutContract({
			families: { note: { layout: { maxWidthPx: 40, align: "left" } } },
		});
		expect(issues.some((issue) => issue.code === "CALLOUT_INVALID_NUMBER")).toBe(true);
		expect(issues.some((issue) => issue.code === "CALLOUT_INVALID_ENUM")).toBe(true);
	});
});

describe("Cycle04 F01: border sides mode", () => {
	it("parses mode sides with top/bottom", () => {
		const { contract, issues } = parseCalloutContract({
			defaults: {
				border: {
					mode: "sides",
					top: true,
					bottom: true,
					start: false,
					end: false,
					widthPx: 2,
				},
			},
		});
		expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
		expect(contract.defaults.border?.mode).toBe("sides");
		expect(contract.defaults.border?.top).toBe(true);
		expect(contract.defaults.border?.bottom).toBe(true);
	});
	it("emits block borders for sides mode", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					border: {
						mode: "sides",
						top: true,
						bottom: false,
						color: "#112233",
						widthPx: 3,
					},
				},
			},
		});
		expect(css).toContain("border-block-start:3px solid");
		expect(css).not.toContain("border-block-end:3px");
	});
	it("parses per-side object properties (widthPx/style/color/opacity)", () => {
		const { contract, issues } = parseCalloutContract({
			defaults: {
				border: {
					mode: "sides",
					top: { widthPx: 4, style: "dashed", color: "#112233", opacity: 0.8 },
					bottom: true,
				},
			},
		});
		expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
		const top = contract.defaults.border?.top;
		expect(typeof top === "object" && top.widthPx === 4).toBe(true);
		expect(contract.defaults.border?.bottom).toBe(true);
	});
	it("rejects invalid per-side values with warnings and drops the side", () => {
		const { contract, issues } = parseCalloutContract({
			defaults: {
				border: {
					mode: "sides",
					top: { widthPx: 99, style: "wavy", color: "nope" },
				},
			},
		});
		expect(issues.filter((i) => i.severity === "warning").length).toBeGreaterThanOrEqual(3);
		expect(contract.defaults.border?.top).toBeUndefined();
	});
	it("emits independent per-side width/style/color", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					border: {
						mode: "sides",
						top: { widthPx: 4, style: "dashed", color: "#ff0000" },
						start: { widthPx: 2, color: "#00ff00", opacity: 0.5 },
						bottom: true,
						widthPx: 1,
						color: "#112233",
					},
				},
			},
		});
		expect(css).toContain("border-block-start:4px dashed rgb(255, 0, 0);");
		expect(css).toContain("border-inline-start:2px solid");
		expect(css).toContain("rgba(0, 255, 0, 0.5)");
		expect(css).toContain("border-block-end:1px solid");
	});
	it("falls back to shared color when a side omits it", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					border: {
						mode: "sides",
						top: { widthPx: 5 },
						color: "#112233",
					},
				},
			},
		});
		expect(css).toContain("border-block-start:5px solid rgb(17, 34, 51);");
	});
	it("supports per-side styling in logical mode", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: {
				defaults: {
					border: {
						mode: "logical",
						start: { widthPx: 6, style: "double", color: "#112233" },
						end: true,
						widthPx: 1,
					},
				},
			},
		});
		expect(css).toContain("border-inline-start:6px double rgb(17, 34, 51);");
		expect(css).toContain("border-inline-end:1px solid");
	});
});

describe("Cycle04 F01: density presets", () => {
	it("parses compact/standard/spacious", () => {
		const { contract, issues } = parseCalloutContract({
			defaults: { density: "compact" },
		});
		expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
		expect(contract.defaults.density).toBe("compact");
	});
	it("emits compact padding rules", () => {
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: { defaults: { density: "compact" } },
		});
		expect(css).toContain("padding-block:0.4rem");
	});
});

describe("C3-CAL-04: independent header/content surface emission across all families", () => {
	it("emits distinct header and content surfaces for every one of the 12 families", () => {
		const families = Object.fromEntries(
			CALLOUT_FAMILIES.map((family, index) => {
				const headerHex = `#${(index + 1).toString().padStart(2, "0")}${(index + 1).toString().padStart(2, "0")}11`;
				const contentHex = `#${(index + 1).toString().padStart(2, "0")}${(index + 1).toString().padStart(2, "0")}22`;
				return [
					family,
					{
						headerSurface: { type: "solid", color: headerHex },
						contentSurface: { type: "solid", color: contentHex },
					},
				];
			}),
		);
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: STYLES,
			callouts: { families },
		});
		for (const [family, surfaces] of Object.entries(families) as [
			string,
			{ headerSurface: { color: string }; contentSurface: { color: string } },
		][]) {
			const familyRules = css
				.split("}")
				.filter((rule) => rule.includes(`data-callout="${family}"`));
			const titleRule = familyRules.find((rule) => rule.includes(".callout-title{"));
			const contentRule = familyRules.find((rule) => rule.includes(".callout-content{"));
			expect(titleRule, `header surface for ${family}`).toContain(
				`background:${surfaces.headerSurface.color}`,
			);
			expect(contentRule, `content surface for ${family}`).toContain(
				`background:${surfaces.contentSurface.color}`,
			);
		}
	});
});
