import { describe, expect, it, vi } from "vitest";
import { NoteStylingService } from "../../../src/features/styling/note-styling-service";
import type { NoteStylingPorts } from "../../../src/features/styling/note-styling-service";

describe("NoteStylingService.applySaved", () => {
	it("persists assignment only after successful save", async () => {
		const save = vi.fn(async () => true);
		const setPalette = vi.fn(() => true);
		const ports: NoteStylingPorts = {
			getActiveNotePath: () => "Notes/demo.md",
			getRecordData: () => ({ id: "pal-1", roleColors: { le: "#0ff" } }),
			controller: {
				setPalette,
				setBackground: vi.fn(() => true),
				clearPalette: vi.fn(() => true),
				clearBackground: vi.fn(() => true),
				getState: () => ({ session: null }),
			} as unknown as NoteStylingPorts["controller"],
			onSessionChanged: vi.fn(),
			loadSaved: () => ({ version: 1, notes: {} }),
			save,
		};
		const service = new NoteStylingService(ports);
		const result = await service.applySaved("palette", "pal-1");
		expect(result.ok).toBe(true);
		expect(setPalette).toHaveBeenCalled();
		expect(save).toHaveBeenCalled();
	});

	it("reports failure when persistence fails after session apply", async () => {
		const ports: NoteStylingPorts = {
			getActiveNotePath: () => "Notes/demo.md",
			getRecordData: () => ({ id: "pal-1", roleColors: {} }),
			controller: {
				setPalette: vi.fn(() => true),
				setBackground: vi.fn(() => true),
				clearPalette: vi.fn(() => true),
				clearBackground: vi.fn(() => true),
				getState: () => ({ session: null }),
			} as unknown as NoteStylingPorts["controller"],
			onSessionChanged: vi.fn(),
			loadSaved: () => ({ version: 1, notes: {} }),
			save: vi.fn(async () => false),
		};
		const service = new NoteStylingService(ports);
		const result = await service.applySaved("palette", "pal-1");
		expect(result.ok).toBe(false);
		expect(result.message).toMatch(/persistence failed/i);
	});
});
