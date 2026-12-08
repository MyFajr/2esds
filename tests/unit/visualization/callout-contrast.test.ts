import { describe, expect, it } from "vitest";
import { computeCalloutContrastDiagnostics } from "../../../src/core/visualization/callout-contrast";
import { parseCalloutContract } from "../../../src/core/visualization/callout-contract";

const STYLES = {
	"st-da": { classId: "st-da" as const, color: "#ff465a" },
	"st-no": { classId: "st-no" as const, color: "#94a3b8" },
};

function diagnostics(callouts: unknown) {
	const { contract } = parseCalloutContract(callouts as Record<string, unknown>);
	return computeCalloutContrastDiagnostics({ contract, semanticStyles: STYLES });
}

describe("Cycle04 F02: gradient continuous minimum", () => {
	it("stop colors alone pass, but the interpolated midpoint fails the diagnostic", () => {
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

	it("uniform gradient keeps stop-only behavior when every sample passes", () => {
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

describe("Cycle04 F02: border contrast", () => {
	it("flags a border color below 3:1 against the content surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#777777" },
				border: { mode: "all", color: "#888888", widthPx: 2 },
			},
		};
		const issues = diagnostics(callouts);
		const borderIssue = issues.find((i) => i.path.includes("border.color"));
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
		const issues = diagnostics(callouts);
		expect(issues.find((i) => i.path.includes("border.color"))).toBeUndefined();
	});

	it("passes when border color meets 3:1 against the surface", () => {
		const callouts = {
			defaults: {
				surface: { type: "solid", color: "#ffffff" },
				border: { mode: "all", color: "#000000", widthPx: 1 },
			},
		};
		const issues = diagnostics(callouts);
		expect(issues.find((i) => i.path.includes("border.color"))).toBeUndefined();
	});
});
