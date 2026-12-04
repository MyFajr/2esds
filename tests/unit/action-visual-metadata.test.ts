import { describe, expect, it } from "vitest";
import { CANONICAL_ACTION_IDS } from "../../src/features/actions/canonical-registry";
import {
	ACTION_VISUAL_METADATA,
	getActionVisualMetadata,
	listActionIconKeys,
} from "../../src/features/actions/action-visual-metadata";

describe("G-07 action visual metadata", () => {
	it("covers all 121 canonical action IDs exactly once", () => {
		expect(ACTION_VISUAL_METADATA.length).toBe(121);
		expect(new Set(ACTION_VISUAL_METADATA.map((row) => row.id)).size).toBe(121);
		for (const id of CANONICAL_ACTION_IDS) {
			expect(getActionVisualMetadata(id)?.id).toBe(id);
		}
	});

	it("assigns a non-empty Lucide icon key from Stage 5 proposal for every action", () => {
		for (const row of ACTION_VISUAL_METADATA) {
			expect(row.iconKey.trim().length).toBeGreaterThan(0);
			expect(row.iconSource).toBe("stage5-proposal");
			expect(row.accessibleName.trim().length).toBeGreaterThan(0);
			expect(row.label.trim().length).toBeGreaterThan(0);
		}
		expect(listActionIconKeys().length).toBeGreaterThan(20);
	});

	it("maps palette/background library actions to distinct icons", () => {
		expect(getActionVisualMetadata("action.library.open.palette")?.iconKey).toBe("palette");
		expect(getActionVisualMetadata("action.library.open.background")?.iconKey).toBe("image");
	});
});
