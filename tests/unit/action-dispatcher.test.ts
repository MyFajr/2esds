import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";

describe("ActionDispatcher", () => {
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
