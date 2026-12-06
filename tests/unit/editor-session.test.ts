import { describe, expect, it } from "vitest";
import { semanticClassIds } from "../../src/core/semantic-classes/ids";
import { EditorSession } from "../../src/features/editors/editor-session";
import { detectRevisionConflict } from "../../src/features/editors/types";

describe("EditorSession", () => {
	it("validates palette roles only for approved semantic IDs with issue codes", () => {
		const role = semanticClassIds[0]!;
		const session = new EditorSession();
		session.open("palette", "p1", "Named");
		session.setRoleColor(role, "#112233");
		expect(session.getDraft()?.roleColors[role]?.color).toBe("#112233");
		session.setRoleColor(role, "bad");
		const draft = session.getDraft();
		expect(draft?.fieldErrors[`role.${role}.color`]).toBeTruthy();
		expect(draft?.issues.some((issue) => issue.code === "PALETTE_ROLE_COLOR_FORMAT")).toBe(
			true,
		);
		expect(semanticClassIds.length).toBe(30);
	});

	it("rejects background base color and preserves invalid draft values", () => {
		const session = new EditorSession();
		session.open("background", "b1", "Sky");
		session.updateBaseColor("nope");
		expect(session.getDraft()?.baseColor).toBe("nope");
		expect(session.getDraft()?.fieldErrors.baseColor).toBeTruthy();
		expect(session.getDraft()?.layers.length).toBeGreaterThan(0);
	});

	it("does not allow role colors on background drafts", () => {
		const role = semanticClassIds[0]!;
		const session = new EditorSession();
		session.open("background", "b1", "Sky");
		expect(() => session.setRoleColor(role, "#ffffff")).toThrow(/Palette/);
	});

	it("supports bounded undo and redo for editor changes", () => {
		const session = new EditorSession();
		session.open("palette", "p1", "Initial", "first");
		session.updateName("Changed");
		session.updateNotes("second");
		expect(session.getDraft()?.name).toBe("Changed");
		expect(session.getDraft()?.notes).toBe("second");
		expect(session.undo()).toBe(true);
		expect(session.getDraft()?.notes).toBe("first");
		expect(session.undo()).toBe(true);
		expect(session.getDraft()?.name).toBe("Initial");
		expect(session.undo()).toBe(false);
		expect(session.redo()).toBe(true);
		expect(session.getDraft()?.name).toBe("Changed");
		expect(session.redo()).toBe(true);
		expect(session.getDraft()?.notes).toBe("second");
		expect(session.redo()).toBe(false);
	});

	// prettier-ignore
	it("flags revision conflict without wiping draft fields", () => {
		const session = new EditorSession();
		session.open("palette", "p1", "Named", "", {
			baseRevision: 1,
			knownStoreRevision: 1,
		});
		session.updateNotes("keep me");
		session.setKnownStoreRevision(3);
		const draft = session.getDraft();
		expect(detectRevisionConflict(1, 3)).toBe(true);
		expect(draft?.status).toBe("conflict");
		expect(draft?.notes).toBe("keep me");
	});
});
