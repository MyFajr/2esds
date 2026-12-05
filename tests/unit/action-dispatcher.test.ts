import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";

describe("ActionDispatcher", () => {
	it("does not report success when a handler returns no outcome", async () => {
		const dispatcher = new ActionDispatcher();
		dispatcher.register("action.search.clear", () => undefined);
		const result = await dispatcher.dispatch("action.search.clear", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 6,
		});
		expect(result.tone).toBe("warning");
		expect(result.message).toContain("success was not reported");
	});

	it("runs a registered canonical handler", async () => {
		const dispatcher = new ActionDispatcher();
		dispatcher.register("action.search.clear", () => ({
			tone: "success",
			message: "cleared",
			profile: "READ",
		}));
		const result = await dispatcher.dispatch("action.search.clear", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 6,
		});
		expect(result.tone).toBe("success");
	});
});
