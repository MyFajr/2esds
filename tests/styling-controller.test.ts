import { describe, expect, it } from "vitest";
import { StylingController } from "../src/features/styling/styling-controller";
import palette from "./fixtures/palettes/valid-palette-v2-stage2-ids.json";
import background from "./fixtures/backgrounds/valid-background-multi-layer.json";

describe("StylingController independent branches", () => {
	it("applies Palette alone and later adds Background without replacing Palette", () => {
		const controller = new StylingController();
		expect(controller.setPalette(palette)).toBe(true);
		expect(controller.getState().session?.paletteId).toBe(palette.id);
		expect(controller.getState().session?.backgroundId).toBeUndefined();

		expect(controller.setBackground(background)).toBe(true);
		expect(controller.getState().session?.paletteId).toBe(palette.id);
		expect(controller.getState().session?.backgroundId).toBe(background.id);
	});

	it("applies Background alone and later adds Palette without replacing Background", () => {
		const controller = new StylingController();
		expect(controller.setBackground(background)).toBe(true);
		expect(controller.getState().session?.paletteId).toBeUndefined();
		expect(controller.getState().session?.backgroundId).toBe(background.id);

		expect(controller.setPalette(palette)).toBe(true);
		expect(controller.getState().session?.paletteId).toBe(palette.id);
		expect(controller.getState().session?.backgroundId).toBe(background.id);
	});

	it("unapplies each branch independently and preserves the other", () => {
		const controller = new StylingController();
		expect(controller.activate(palette, background)).toBe(true);

		expect(controller.clearPalette()).toBe(true);
		expect(controller.getState().session?.paletteId).toBeUndefined();
		expect(controller.getState().session?.backgroundId).toBe(background.id);

		expect(controller.clearBackground()).toBe(true);
		expect(controller.getState().session).toBeNull();
	});
});
