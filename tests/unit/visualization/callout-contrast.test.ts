import { describe, expect, it } from "vitest";
import { computeCalloutContrastDiagnostics } from "../../../src/core/visualization/callout-contrast";
import { parseCalloutContract } from "../../../src/core/visualization/callout-contract";

const STYLES = {
	"st-da": { classId: "st-da" as const, color: "#ff465a" },
	"st-no": { classId: "st-no" as const, color: "#94a3b8" },
};

function diagnostics(callouts: unknown, pageBackgrounds: readonly string[] = []) {
	const { contract } = parseCalloutContract(callouts as Record<string, unknown>);
	return computeCalloutContrastDiagnostics({
		contract,
		semanticStyles: STYLES,
		pageBackgrounds,
	});
}

describe("Cycle04 F02: conservative gradient interval bounds", () => {
	it("detects low contrast inside interpolated gradient segments", () => {
		const gradient = {
			defaults: {
				color: "#ffffff",
				surface: {
					type: "gradient",
					angleDeg: 90,
					stops: [
						{ color: "#000000", positionPct: 0 },
						{ color: "#ffffff", positionPct: 100 },
					],
					fallback: "#000000",
				},
				bodyColor: "#808080",
			},
		};
		const issues = diagnostics(gradient);
		const gradientIssue = issues.find((i) => i.path.includes("bodyColor"));
		expect(gradientIssue).toBeDefined();
		expect(gradientIssue?.code).toBe("CALLOUT_CONTRAST_LOW");
	});

	it("uniform gradient passes when every interval remains above threshold", () => {
		const gradient = {
			defaults: {
				color: "#ffffff",
				surface: {
					type: "gradient",
					angleDeg: 90,
					stops: [
						{ color: "#000000", positionPct: 0 },
						{ color: "#111111", positionPct: 100 },
					],
					fallback: "#000000",
				},
				bodyColor: "#ffffff",
			},
		};
		const issues = diagnostics(gradient);
		expect(issues.filter((i) => i.path.includes("bodyColor"))).toHaveLength(0);
	});
});

describe("Cycle04 F02: actual page surfaces and narrow gradient features", () => {
	it("does not assume white/black when a transparent page surface is unknown", () => {
		const issues = diagnostics({
			defaults: {
				surface: { type: "transparent" },
				bodyColor: "#ffffff",
			},
		});
		expect(
			issues.some(
				(issue) =>
					issue.path === "callouts.note.bodyColor" &&
					issue.code === "CALLOUT_CONTRAST_UNKNOWN",
			),
		).toBe(true);
	});

	it("uses the supplied actual page background for transparent surfaces", () => {
		const issues = diagnostics(
			{
				defaults: {
					surface: { type: "transparent" },
					bodyColor: "#ffffff",
					titleColor: "#ffffff",
				},
			},
			["#000000"],
		);
		expect(
			issues.some(
				(issue) =>
					issue.path === "callouts.note.bodyColor" &&
					issue.code === "CALLOUT_CONTRAST_UNKNOWN",
			),
		).toBe(false);
	});

	it("detects a narrow failing gradient segment between conventional sample points", () => {
		const issues = diagnostics({
			defaults: {
				surface: {
					type: "gradient",
					angleDeg: 90,
					stops: [
						{ color: "#000000", positionPct: 0 },
						{ color: "#ffffff", positionPct: 2 },
						{ color: "#000000", positionPct: 3 },
						{ color: "#000000", positionPct: 100 },
					],
					fallback: "#000000",
				},
				bodyColor: "#808080",
			},
		});
		expect(
			issues.some(
				(issue) =>
					issue.path === "callouts.note.bodyColor" &&
					issue.code === "CALLOUT_CONTRAST_LOW",
			),
		).toBe(true);
	});

	it("does not claim a border pass when the outside page surface is unknown", () => {
		const issues = diagnostics({
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				border: { mode: "all", color: "#000000" },
			},
		});
		expect(
			issues.some(
				(issue) =>
					issue.path === "callouts.note.border.top" &&
					issue.code === "CALLOUT_CONTRAST_UNKNOWN",
			),
		).toBe(true);
	});
});

describe("Cycle04 F02: border contrast", () => {
	it("flags a border color below 3:1 against the content surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#777777" },
				border: { mode: "all", color: "#888888", widthPx: 2 },
			},
		};
		const issues = diagnostics(callouts, ["#ffffff"]);
		const borderIssue = issues.find((i) => i.path === "callouts.note.border.top");
		expect(borderIssue).toBeDefined();
		expect(borderIssue?.code).toBe("CALLOUT_CONTRAST_LOW");
	});

	it("does not flag border:none even with a low-contrast color", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#777777" },
				border: { mode: "none", color: "#888888" },
			},
		};
		const issues = diagnostics(callouts, ["#ffffff"]);
		expect(issues.find((i) => i.path.includes(".border."))).toBeUndefined();
	});

	it("passes when border color meets 3:1 against the surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				border: { mode: "all", color: "#000000", widthPx: 1 },
			},
		};
		const issues = diagnostics(callouts, ["#ffffff"]);
		expect(issues.find((i) => i.path.includes(".border."))).toBeUndefined();
	});
});

describe("Cycle04 F02: separator contrast", () => {
	it("flags a separator color below 3:1 against the header surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#888888" },
				separatorColor: "#999999",
			},
		};
		const issues = diagnostics(callouts);
		const separatorIssue = issues.find((i) => i.path === "callouts.note.separatorColor");
		expect(separatorIssue).toBeDefined();
		expect(separatorIssue?.code).toBe("CALLOUT_CONTRAST_LOW");
	});

	it("passes when the separator color meets 3:1 against the header surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				separatorColor: "#000000",
			},
		};
		const issues = diagnostics(callouts);
		expect(issues.find((i) => i.path.includes("separatorColor"))).toBeUndefined();
	});

	it("evaluates against headerSurface when it differs from the content surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				headerSurface: { type: "solid", color: "#888888" },
				separatorColor: "#999999",
			},
		};
		const issues = diagnostics(callouts);
		expect(issues.find((i) => i.path.includes("separatorColor"))).toBeDefined();
	});

	it("ignores an invalid separator token after the parser reports it", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				separatorColor: "not-a-color",
			},
		};
		const issues = diagnostics(callouts);
		expect(issues.find((i) => i.path.includes("separatorColor"))).toBeUndefined();
	});
});

describe("Cycle04 F02: complete adjacent-surface diagnostics", () => {
	it("composites translucent solid surfaces over both possible page bounds", () => {
		const issues = diagnostics(
			{
				defaults: {
					surface: { type: "solid", color: "rgba(0, 0, 0, 0.5)" },
					bodyColor: "#000000",
				},
			},
			["#ffffff", "#000000"],
		);
		expect(
			issues.some((i) => i.path.includes("bodyColor") && i.code === "CALLOUT_CONTRAST_LOW"),
		).toBe(true);
	});

	it("evaluates explicit text and surfaces without requiring an accent color", () => {
		const { contract } = parseCalloutContract({
			defaults: {
				surface: { type: "solid", color: "#777777" },
				bodyColor: "#888888",
			},
		});
		const issues = computeCalloutContrastDiagnostics({ contract, semanticStyles: {} });
		expect(
			issues.some(
				(i) => i.path === "callouts.note.bodyColor" && i.code === "CALLOUT_CONTRAST_LOW",
			),
		).toBe(true);
	});

	it("reports unknown body and link contrast for transparent surfaces", () => {
		const issues = diagnostics({
			defaults: {
				surface: { type: "transparent" },
				bodyColor: "#ffffff",
				linkColor: "#ffffff",
			},
		});
		expect(
			issues.some(
				(i) =>
					i.path === "callouts.note.bodyColor" && i.code === "CALLOUT_CONTRAST_UNKNOWN",
			),
		).toBe(true);
		expect(
			issues.some(
				(i) =>
					i.path === "callouts.note.linkColor" && i.code === "CALLOUT_CONTRAST_UNKNOWN",
			),
		).toBe(true);
	});

	it("checks independent per-side border colors against adjacent surfaces", () => {
		const issues = diagnostics(
			{
				defaults: {
					surface: { type: "solid", color: "#777777" },
					border: {
						mode: "sides",
						start: { color: "#888888", widthPx: 2 },
					},
				},
			},
			["#ffffff"],
		);
		expect(
			issues.some(
				(i) =>
					i.path === "callouts.note.border.start.color" &&
					i.code === "CALLOUT_CONTRAST_LOW",
			),
		).toBe(true);
	});
});
