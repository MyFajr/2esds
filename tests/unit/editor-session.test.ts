import { describe, expect, it } from "vitest";
import { semanticClassIds } from "../../src/core/semantic-classes/ids";
import { EditorSession } from "../../src/features/editors/editor-session";

describe("EditorSession", () => {
	it("validates palette roles only for approved semantic IDs", () => {
		const role = semanticClassIds[0]!;
		const session = new EditorSession();
		session.open("palette", "p1", "Named");
		session.setRoleColor(role, "#112233");
		expect(session.getDraft()?.roleColors[role]?.color).toBe("#112233");
		session.setRoleColor(role, "bad");
		expect(session.getDraft()?.fieldErrors[`role.${role}.color`]).toBeTruthy();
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
});
