import { describe, expect, it } from "vitest";
import {
	CANONICAL_ACTION_IDS,
	FEEDBACK_PROFILES,
} from "../../src/features/actions/canonical-registry";
import {
	ACTION_VISUAL_METADATA,
	getActionVisualMetadata,
	isVisualMetadataComplete,
	listActionIconKeys,
	listMessageKeys,
} from "../../src/features/actions/action-visual-metadata";

describe("G-07 action visual metadata completeness", () => {
	it("covers all 121 canonical action IDs exactly once", () => {
		expect(ACTION_VISUAL_METADATA.length).toBe(121);
		expect(new Set(ACTION_VISUAL_METADATA.map((row) => row.id)).size).toBe(121);
		for (const id of CANONICAL_ACTION_IDS) {
			expect(getActionVisualMetadata(id)?.id).toBe(id);
		}
		expect(isVisualMetadataComplete()).toBe(true);
	});

	it("includes required G-07 fields for every row", () => {
		for (const row of ACTION_VISUAL_METADATA) {
			expect(row.label.trim().length).toBeGreaterThan(0);
			expect(row.accessibleName.trim().length).toBeGreaterThan(0);
			expect(row.iconKey.trim().length).toBeGreaterThan(0);
			expect(row.iconSource).toBe("stage5-proposal");
			expect(row.placement.trim().length).toBeGreaterThan(0);
			expect(FEEDBACK_PROFILES).toContain(row.feedbackProfile);
			expect(["primary", "secondary", "tertiary"]).toContain(row.priority);
			expect([6, 7]).toContain(row.minStage);
			expect(Array.isArray(row.messageOutcomes)).toBe(true);
		}
		expect(listActionIconKeys().length).toBeGreaterThan(20);
	});

	it("builds deterministic message keys from profile outcomes", () => {
		const keys = listMessageKeys("action.library.open.palette");
		expect(keys.length).toBeGreaterThan(0);
		for (const key of keys) {
			expect(key.startsWith("ui.message.library.open.palette.")).toBe(true);
		}
	});

	it("marks destructive profile actions and keeps palette/background icons distinct", () => {
		const trash = getActionVisualMetadata("action.object.trash");
		expect(trash?.destructive).toBe(true);
		expect(getActionVisualMetadata("action.library.open.palette")?.iconKey).toBe("palette");
		expect(getActionVisualMetadata("action.library.open.background")?.iconKey).toBe("image");
	});
});
