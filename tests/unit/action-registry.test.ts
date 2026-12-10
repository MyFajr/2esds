import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	ACTION_RECORDS,
	CANONICAL_ACTION_IDS,
	FEEDBACK_PROFILES,
	resolveActionId,
} from "../../src/features/actions/canonical-registry";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { availabilityFor, getActionInteractionPolicy } from "../../src/features/actions/registry";
import { getActionVisualMetadata } from "../../src/features/actions/action-visual-metadata";
import { FEEDBACK_PROFILE_CONTRACTS } from "../../src/features/actions/action-interaction-policy";

const STAGE5_ACTION_CONTRACTS = JSON.parse(
	readFileSync(
		new URL("../fixtures/actions/stage5-action-contracts.json", import.meta.url),
		"utf8",
	),
) as { actions: Record<string, { profile: string; messageOutcomes: string[] }> };

describe("canonical action registry", () => {
	it("contains exactly 121 unique stable IDs", () => {
		expect(CANONICAL_ACTION_IDS.length).toBe(121);
		expect(new Set(CANONICAL_ACTION_IDS).size).toBe(121);
		expect(ACTION_RECORDS.length).toBe(121);
	});

	it("keeps all canonical feedback profiles aligned with the Stage 5 action contract", () => {
		for (const record of ACTION_RECORDS) {
			expect(record.feedbackProfile).toBe(
				STAGE5_ACTION_CONTRACTS.actions[record.id]?.profile,
			);
			expect(getActionVisualMetadata(record.id)?.feedbackProfile).toBe(
				record.feedbackProfile,
			);
		}
	});
	it("provides a complete source-backed interaction contract for all 121 actions", () => {
		expect(Object.keys(FEEDBACK_PROFILE_CONTRACTS).sort()).toEqual(
			[...FEEDBACK_PROFILES].sort(),
		);
		for (const record of ACTION_RECORDS) {
			const policy = getActionInteractionPolicy(record.id);
			expect(policy?.feedbackProfile).toBe(record.feedbackProfile);
			expect(policy?.profileContract).toEqual(
				FEEDBACK_PROFILE_CONTRACTS[record.feedbackProfile],
			);
			expect(policy?.profileContract.retry).not.toBe("");
			expect(policy?.profileContract.resultOutcomes.length).toBeGreaterThan(0);
		}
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
		expect(availabilityFor("action.import.background", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.import.bundle", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.library.open.palette", ctx, true)).toBe("enabled");
	});

	it("disables durable-write actions when the persistence host is unavailable", () => {
		const noDurableStorage = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
			hasDurableStorage: false,
		};
		expect(availabilityFor("action.object.trash", noDurableStorage, true)).toBe("disabled");
		expect(
			getActionInteractionPolicy("action.object.trash", noDurableStorage)?.availability,
		).toBe("durable-storage-required");
		expect(
			availabilityFor("action.object.create", { ...noDurableStorage, stageCeiling: 6 }, true),
		).toBe("enabled");
	});

	it("requires durable storage for every ZIP import scope", () => {
		const noDurableStorage = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
			hasDurableStorage: false,
		};
		for (const action of [
			"action.import.palette",
			"action.import.background",
			"action.import.bundle",
		] as const) {
			expect(availabilityFor(action, noDurableStorage, true)).toBe("disabled");
			expect(getActionInteractionPolicy(action, noDurableStorage)?.availability).toBe(
				"durable-storage-required",
			);
		}
	});

	it("hides commands whose backing schema or persisted history does not exist", () => {
		const ctx = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		expect(availabilityFor("action.category.update-metadata", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.search.history.clear", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.editor.preview", ctx, true)).toBe("hidden");
		expect(availabilityFor("action.settings.hotkey.configure", ctx, true)).toBe("hidden");
		expect(getActionInteractionPolicy("action.category.update-metadata")?.availability).toBe(
			"hidden-not-applicable",
		);
		expect(getActionInteractionPolicy("action.search.history.clear")?.availability).toBe(
			"hidden-not-applicable",
		);
	});

	it("hides deprecated aliases while retaining the canonical handler", () => {
		const ctx = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		expect(availabilityFor("action.library.open.trash", ctx, false)).toBe("hidden");
		expect(availabilityFor("action.trash.open", ctx, true)).toBe("enabled");
		expect(getActionInteractionPolicy("action.library.open.trash")?.availability).toBe(
			"deprecated-alias-to-canonical",
		);
	});

	it("gates cancel actions to active operations and hides the unsupported backup cancel", () => {
		const base = {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7 as const,
		};
		expect(availabilityFor("action.import.cancel", base, true)).toBe("hidden");
		expect(availabilityFor("action.import.cancel", { ...base, activeImport: true }, true)).toBe(
			"enabled",
		);
		expect(availabilityFor("action.export.cancel", base, true)).toBe("hidden");
		expect(availabilityFor("action.export.cancel", { ...base, activeExport: true }, true)).toBe(
			"enabled",
		);
		expect(availabilityFor("action.backup.cancel", base, true)).toBe("hidden");
	});

	it("exposes explicit per-action confirmation, undo, retry, cancel and message-key policy", () => {
		const trash = getActionInteractionPolicy("action.object.trash");
		expect(trash?.confirmation).toBe("required-handler-gate");
		expect(trash?.retry).toBe("not-declared");
		expect(trash?.messageKeys).toContain("ui.message.object.trash.confirm-title");

		const promptOnly = getActionInteractionPolicy("action.search.history.clear");
		expect(promptOnly?.confirmation).toBe("prompt-key-declared-no-handler-gate");

		expect(getActionInteractionPolicy("action.editor.undo")?.undo).toBe("editor-undo-control");
		expect(getActionInteractionPolicy("action.operation.undo")?.undo).toBe(
			"operation-undo-control",
		);
		expect(getActionInteractionPolicy("action.import.cancel")?.cancel).toBe(
			"active-import-only",
		);
		expect(getActionInteractionPolicy("action.backup.cancel")?.cancel).toBe(
			"not-applicable-no-active-backup",
		);
		expect(getActionInteractionPolicy("action.not.real")).toBeNull();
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
