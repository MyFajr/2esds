import { describe, expect, it } from "vitest";
import {
	ACTION_RECORDS,
	CANONICAL_ACTION_IDS,
	FEEDBACK_PROFILES,
	resolveActionId,
} from "../../src/features/actions/canonical-registry";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { availabilityFor } from "../../src/features/actions/registry";

describe("canonical action registry", () => {
	it("contains exactly 121 unique stable IDs", () => {
		expect(CANONICAL_ACTION_IDS.length).toBe(121);
		expect(new Set(CANONICAL_ACTION_IDS).size).toBe(121);
		expect(ACTION_RECORDS.length).toBe(121);
	});

	it("exposes exactly 13 feedback profiles", () => {
		expect(FEEDBACK_PROFILES.length).toBe(13);
		expect(new Set(FEEDBACK_PROFILES).size).toBe(13);
	});

	it("resolves G-09 trash alias to canonical action.trash.open", () => {
		expect(resolveActionId("action.library.open.trash")).toBe("action.trash.open");
		expect(resolveActionId("action.trash.open")).toBe("action.trash.open");
	});

	it("hides Stage 7 actions when stageCeiling is 6", () => {
		const ctx = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 6 as const,
		};
		expect(availabilityFor("action.import.palette", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.library.open.palette", ctx, true)).toBe("enabled");
	});

	it("dispatcher rejects unknown ids and duplicate handler registration", async () => {
		const dispatcher = new ActionDispatcher();
		const unknown = await dispatcher.dispatch("action.not.real", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 6,
		});
		expect(unknown.tone).toBe("danger");
		dispatcher.register("action.library.open.palette", () => ({
			tone: "success",
			message: "ok",
		}));
		expect(() =>
			dispatcher.register("action.library.open.palette", () => ({
				tone: "success",
				message: "dup",
			})),
		).toThrow(/Duplicate/);
	});
});
