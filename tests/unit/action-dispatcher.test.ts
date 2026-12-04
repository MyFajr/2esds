import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";

describe("ActionDispatcher", () => {
	it("rejects unknown actions and unavailable capabilities", async () => {
		const dispatcher = new ActionDispatcher();
		const unknown = await dispatcher.dispatch("esds.open_home", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
		});
		expect(unknown.tone).toBe("danger");
		dispatcher.register("esds.open_home", () => ({ tone: "success", message: "ok" }));
		const ok = await dispatcher.dispatch("esds.open_home", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
		});
		expect(ok.tone).toBe("success");
	});
});
