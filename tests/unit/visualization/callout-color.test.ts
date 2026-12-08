import { describe, expect, it } from "vitest";
import {
	parseHostSemver,
	resolveCalloutColorHostFormat,
	serializeCalloutColorForHost,
} from "../../../src/core/visualization/callout-color";
import { buildCalloutStyles } from "../../../src/core/visualization/callout-styles";
import { createStyleSession } from "../../../src/core/visualization/apply";

import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

const PALETTE = {
	schemaVersion: "2.0",
	type: "esds-palette",
	id: "p-test",
	name: "P0-B Test Palette",
	paletteVersion: "1",
	semanticRoles: Object.fromEntries(
		semanticClassIds.map((id) => [id, { color: id === "st-da" ? "#ff465a" : "#3b82f6" }]),
	),
};

describe("P0-B: host semver parsing (strict numeric)", () => {
	it("parses strict numeric versions", () => {
		expect(parseHostSemver("1.13.0")).toEqual({ major: 1, minor: 13, patch: 0 });
		expect(parseHostSemver("1.5.0")).toEqual({ major: 1, minor: 5, patch: 0 });
		expect(parseHostSemver(" 1.16.2 ")).toEqual({ major: 1, minor: 16, patch: 2 });
	});

	it("rejects prerelease, build metadata, partial and non-numeric input", () => {
		expect(parseHostSemver("1.13.0-beta")).toBeNull();
		expect(parseHostSemver("1.13.0+build.7")).toBeNull();
		expect(parseHostSemver("1.9")).toBeNull();
		expect(parseHostSemver("1")).toBeNull();
		expect(parseHostSemver("abc")).toBeNull();
		expect(parseHostSemver("")).toBeNull();
		expect(parseHostSemver(null)).toBeNull();
		expect(parseHostSemver(undefined)).toBeNull();
	});
});

describe("P0-B: version matrix for --callout-color format", () => {
	it("uses the legacy triplet below 1.13.0 (minAppVersion 1.5.0)", () => {
		expect(resolveCalloutColorHostFormat("1.5.0")).toEqual({
			format: "triplet",
			proven: true,
		});
		expect(resolveCalloutColorHostFormat("1.12.9")).toEqual({
			format: "triplet",
			proven: true,
		});
	});

	it("uses the full CSS color from 1.13.0 onward", () => {
		expect(resolveCalloutColorHostFormat("1.13.0")).toEqual({
			format: "css-color",
			proven: true,
		});
		expect(resolveCalloutColorHostFormat("1.16.2")).toEqual({
			format: "css-color",
			proven: true,
		});
	});

	it("treats missing, invalid and prerelease versions as unknown and never proven", () => {
		for (const version of [null, undefined, "", "abc", "1.9", "1.13.0-beta", "1.13.0+dev"]) {
			const decision = resolveCalloutColorHostFormat(version);
			expect(decision.format).toBe("triplet");
			expect(decision.proven).toBe(false);
			expect(decision.diagnostic?.code).toBe("HOST_API_VERSION_UNKNOWN");
			expect(decision.diagnostic?.severity).toBe("warning");
		}
	});
});

describe("P0-B: serialization exactness", () => {
	const opaque = { r: 255, g: 0, b: 0, a: 1 };
	const alpha = { r: 255, g: 0, b: 0, a: 0.5 };

	it("serializes the full CSS color on >= 1.13.0 with alpha preserved", () => {
		const proven = resolveCalloutColorHostFormat("1.16.2");
		expect(serializeCalloutColorForHost(opaque, proven)).toBe("rgb(255, 0, 0)");
		expect(serializeCalloutColorForHost(alpha, proven)).toBe("rgba(255, 0, 0, 0.5)");
	});

	it("serializes the legacy triplet on < 1.13.0 and unknown hosts", () => {
		const legacy = resolveCalloutColorHostFormat("1.12.9");
		expect(serializeCalloutColorForHost(opaque, legacy)).toBe("255, 0, 0");
		const unknown = resolveCalloutColorHostFormat(undefined);
		expect(serializeCalloutColorForHost(alpha, unknown)).toBe("255, 0, 0");
	});
});

describe("P0-B: buildCalloutStyles host adaptation", () => {
	const input = {
		semanticStyles: {
			"st-da": { classId: "st-da" as const, color: "#ff465a" },
		},
	};

	it("emits the legacy triplet by default (no host version given)", () => {
		const css = buildCalloutStyles(".esds-root", { ...input });
		expect(css).toContain("--callout-color:255, 70, 90;");
		expect(css).not.toContain("--callout-color:rgb(");
	});

	it("emits explicit rgba accent properties with deconstructed channels (alpha-safe)", () => {
		const css = buildCalloutStyles(".esds-root", {
			...input,
			hostApiVersion: "1.16.2",
		});
		expect(css).toContain("--callout-color:rgb(255, 70, 90);");
		expect(css).toContain("border:1px solid rgba(255, 70, 90,0.45);");
		expect(css).toContain("background:rgba(255, 70, 90,0.08);");
		expect(css).toContain(".callout-title{color:rgb(255, 70, 90);font-weight:600;}");
	});

	it("keeps the legacy triplet plus explicit accents on unknown hosts", () => {
		const css = buildCalloutStyles(".esds-root", {
			...input,
			hostApiVersion: "not-a-version",
		});
		expect(css).toContain("--callout-color:255, 70, 90;");
		expect(css).toContain("border:1px solid rgba(255, 70, 90,0.45);");
	});
});

describe("P0-B: alpha preservation through the palette plan", () => {
	it("preserves #RRGGBBAA alpha in the css-color format on >= 1.13.0", () => {
		const result = createStyleSession({
			palette: {
				...PALETTE,
				callouts: {
					danger: { color: "#ff465a80" },
				},
			},
			hostApiVersion: "1.16.2",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.stylesheet).toContain("--callout-color:rgba(255, 70, 90, 0.502);");
	});

	it("drops alpha only for the legacy triplet while accent properties keep channels", () => {
		const result = createStyleSession({
			palette: {
				...PALETTE,
				callouts: {
					danger: { color: "#ff465a80" },
				},
			},
			hostApiVersion: "1.5.0",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.stylesheet).toContain("--callout-color:255, 70, 90;");
		expect(result.session.stylesheet).toContain("rgba(255, 70, 90,0.08)");
	});
});
