import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	CANONICAL_ACTION_IDS,
	FEEDBACK_PROFILES,
} from "../../src/features/actions/canonical-registry";
import { getActionInteractionPolicy } from "../../src/features/actions/registry";

const STAGE5_ACTION_CONTRACTS = JSON.parse(
	readFileSync(
		new URL("../fixtures/actions/stage5-action-contracts.json", import.meta.url),
		"utf8",
	),
) as { actions: Record<string, { profile: string; messageOutcomes: string[] }> };
import {
	ACTION_ICON_CATALOG_VERSION,
	isActionIconId,
} from "../../src/features/actions/action-icon-catalog";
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
			expect(row.iconSource).toBe("lucide-0.446.0-name-checked");
			expect(isActionIconId(row.iconKey)).toBe(true);
			expect(row.placement.trim().length).toBeGreaterThan(0);
			expect(FEEDBACK_PROFILES).toContain(row.feedbackProfile);
			expect(["primary", "secondary", "tertiary"]).toContain(row.priority);
			expect([6, 7]).toContain(row.minStage);
			expect(Array.isArray(row.messageOutcomes)).toBe(true);
		}
		expect(listActionIconKeys().length).toBeGreaterThan(20);
		expect(ACTION_ICON_CATALOG_VERSION).toBe("lucide@0.446.0");
	});

	it("uses Russian labels and accessible names for every action", () => {
		const cyrillic = /[\u0400-\u04FF]/;
		for (const row of ACTION_VISUAL_METADATA) {
			expect(cyrillic.test(row.label), `label for ${row.id} must be Russian`).toBe(true);
			expect(
				cyrillic.test(row.accessibleName),
				`accessibleName for ${row.id} must be Russian`,
			).toBe(true);
		}
	});

	it("matches all 121 Stage 5 feedback profiles and message outcomes", () => {
		for (const row of ACTION_VISUAL_METADATA) {
			const expected = STAGE5_ACTION_CONTRACTS.actions[row.id];
			expect(row.feedbackProfile).toBe(expected?.profile);
			expect([...row.messageOutcomes]).toEqual(expected?.messageOutcomes);
		}
	});
	it("builds deterministic message keys from profile outcomes", () => {
		const keys = listMessageKeys("action.library.open.palette");
		expect(keys.length).toBeGreaterThan(0);
		for (const key of keys) {
			expect(key.startsWith("ui.message.library.open.palette.")).toBe(true);
		}
	});

	it("provides an explicit interaction-policy record for every action", () => {
		for (const id of CANONICAL_ACTION_IDS) {
			const policy = getActionInteractionPolicy(id);
			expect(policy).not.toBeNull();
			expect(policy?.availability).toBeTruthy();
			expect(policy?.confirmation).toBeTruthy();
			expect(policy?.undo).toBeTruthy();
			expect(policy?.retry).toBe("not-declared");
			expect(policy?.cancel).toBeTruthy();
			expect(policy?.messageKeys).toBeDefined();
		}
	});

	it("marks destructive profile actions and keeps palette/background icons distinct", () => {
		const trash = getActionVisualMetadata("action.object.trash");
		expect(trash?.destructive).toBe(true);
		expect(getActionVisualMetadata("action.library.open.palette")?.iconKey).toBe("palette");
		expect(getActionVisualMetadata("action.library.open.background")?.iconKey).toBe("image");
	});
});
