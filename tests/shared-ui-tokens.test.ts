import { describe, expect, it } from "vitest";
import { UI_CSS_VARIABLES, UI_ROOT_CLASS, UI_TOKENS } from "../src/features/shared-ui/tokens";
import { buildUiStylesheet } from "../src/features/shared-ui/stylesheet";

function relativeLuminance(hex: string): number {
	const channels = hex.match(/[0-9a-f]{2}/gi);
	if (!channels || channels.length !== 3) throw new Error(`Invalid hex color: ${hex}`);
	const linear = channels.map((channel) => {
		const value = Number.parseInt(channel, 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastRatio(first: string, second: string): number {
	const values = [relativeLuminance(first), relativeLuminance(second)].sort((a, b) => b - a);
	return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe("shared UI foundation tokens", () => {
	it("keeps all CSS variables in the plugin UI namespace", () => {
		expect(Object.keys(UI_CSS_VARIABLES).every((key) => key.startsWith("--esds-ui-"))).toBe(
			true,
		);
	});

	it("uses the fixed neon cyberpunk surface palette", () => {
		expect(UI_TOKENS.color.background).toBe("#050510");
		expect(UI_TOKENS.color.surface1).toBe("#0A0E1C");
		expect(UI_TOKENS.color.surface2).toBe("#0F1830");
		expect(UI_TOKENS.color.surface3).toBe("#162242");
		expect(UI_TOKENS.color.accentCyan).toBe("#00F0FF");
	});

	it("keeps muted text readable on every foundation surface", () => {
		const surfaces = [
			UI_TOKENS.color.background,
			UI_TOKENS.color.surface1,
			UI_TOKENS.color.surface2,
			UI_TOKENS.color.surface3,
		];
		for (const surface of surfaces) {
			expect(contrastRatio(UI_TOKENS.color.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
		}
	});

	it("keeps component boundaries above the non-text contrast target", () => {
		const surfaces = [
			UI_TOKENS.color.background,
			UI_TOKENS.color.surface1,
			UI_TOKENS.color.surface2,
			UI_TOKENS.color.surface3,
		];
		for (const surface of surfaces) {
			expect(
				contrastRatio(UI_TOKENS.color.outlineAccessible, surface),
			).toBeGreaterThanOrEqual(3);
		}
	});

	it("defines a 48px minimum control target and a separate solid focus color", () => {
		expect(UI_TOKENS.control.minimumTarget).toBe("48px");
		expect(UI_TOKENS.control.focusWidth).toBe("2px");
		expect(UI_TOKENS.color.focus).toBe("#00F0FF");
	});

	it("scopes every component rule beneath the ESDS UI root", () => {
		const css = buildUiStylesheet();
		expect(css).toContain("." + UI_ROOT_CLASS + "{");
		expect(css).toContain("." + UI_ROOT_CLASS + " .esds-ui-button");
		expect(css).toContain("." + UI_ROOT_CLASS + " .esds-ui-card");
		expect(css).not.toMatch(/(^|})\s*(body|html|:root|\.workspace|\.modal)(\s|\{|:)/m);
	});

	it("adapts to available leaf width and respects reduced motion", () => {
		const css = buildUiStylesheet();
		expect(css).toContain("@container esds-ui (max-width:479px)");
		expect(css).toContain("@container esds-ui (min-width:480px) and (max-width:899px)");
		expect(css).toContain("@media (prefers-reduced-motion:reduce)");
	});
});
