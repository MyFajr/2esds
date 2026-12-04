import { describe, expect, it } from "vitest";
import { EditorSession } from "../../src/features/editors/editor-session";

describe("EditorSession", () => {
	it("validates palette and background drafts independently", () => {
		const session = new EditorSession();
		const palette = session.open("palette", "p1", "");
		expect(palette.errors.length).toBeGreaterThan(0);
		session.updateName("Valid palette");
		expect(session.getDraft()?.errors).toEqual([]);
		session.open("background", "b1", "");
		expect(session.getDraft()?.kind).toBe("background");
		expect(session.getDraft()?.errors.length).toBeGreaterThan(0);
	});
});
