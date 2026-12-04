import { describe, expect, it } from "vitest";
import { EditorSession } from "../../src/features/editors/editor-session";

describe("EditorSession", () => {
	it("validates palette and background drafts independently with field errors", () => {
		const session = new EditorSession();
		const palette = session.open("palette", "p1", "");
		expect(palette.fieldErrors.name).toBeTruthy();
		session.updateName("Valid palette");
		expect(session.getDraft()?.errors).toEqual([]);
		session.updateNotes("x".repeat(501));
		expect(session.getDraft()?.fieldErrors.notes).toBeTruthy();
		session.open("background", "b1", "");
		expect(session.getDraft()?.kind).toBe("background");
		expect(session.getDraft()?.fieldErrors.name).toBeTruthy();
	});
});
