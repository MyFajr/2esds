import { describe, expect, it } from "vitest";
import {
	getNoteAssignment,
	listAssignedPaths,
	normalizeNoteAssignments,
	removeNotePaths,
	removeRecordReferences,
	renameNotePath,
	withNoteBackground,
	withNotePalette,
} from "../../../src/features/styling/note-assignments";

describe("note assignments store", () => {
	it("normalizes empty input into an empty v1 structure", () => {
		for (const input of [undefined, null]) {
			const result = normalizeNoteAssignments(input);
			expect(result.ok).toBe(true);
			if (result.ok) {
				expect(result.value).toEqual({ version: 1, notes: {} });
				expect(result.migrated).toBe(false);
			}
		}
	});

	it("migrates a legacy unversioned payload to v1", () => {
		const result = normalizeNoteAssignments({
			notes: { "notes/a.md": { paletteId: "pal-1", backgroundId: null } },
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.value.version).toBe(1);
			expect(result.value.notes["notes/a.md"]).toEqual({
				paletteId: "pal-1",
				backgroundId: null,
			});
			expect(result.migrated).toBe(true);
		}
	});

	it("rejects a newer version and malformed payloads", () => {
		expect(normalizeNoteAssignments({ version: 2, notes: {} }).ok).toBe(false);
		expect(normalizeNoteAssignments("nope").ok).toBe(false);
		expect(normalizeNoteAssignments(42).ok).toBe(false);
	});

	it("drops malformed and empty entries during normalization", () => {
		const result = normalizeNoteAssignments({
			version: 1,
			notes: {
				"a.md": { paletteId: "p", backgroundId: null },
				"b.md": { paletteId: null, backgroundId: null },
				"c.md": "garbage",
				"d.md": { paletteId: 5 },
				"": { paletteId: "x", backgroundId: null },
			},
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(Object.keys(result.value.notes)).toEqual(["a.md"]);
		}
	});

	it("keeps palette and background branches independent", () => {
		let data = normalizeNoteAssignments(undefined);
		expect(data.ok).toBe(true);
		if (!data.ok) return;
		data = { ...data, value: withNotePalette(data.value, "a.md", "pal-1") };
		data = { ...data, value: withNoteBackground(data.value, "a.md", "bg-1") };
		expect(getNoteAssignment(data.value, "a.md")).toEqual({
			paletteId: "pal-1",
			backgroundId: "bg-1",
		});
		const clearedPalette = withNotePalette(data.value, "a.md", null);
		expect(getNoteAssignment(clearedPalette, "a.md")).toEqual({
			paletteId: null,
			backgroundId: "bg-1",
		});
		const clearedBoth = withNoteBackground(clearedPalette, "a.md", null);
		expect(clearedBoth.notes["a.md"]).toBeUndefined();
	});

	it("replaces a branch id without touching the other", () => {
		let data = normalizeNoteAssignments(undefined);
		if (!data.ok) return;
		data = { ...data, value: withNotePalette(data.value, "a.md", "pal-1") };
		data = { ...data, value: withNoteBackground(data.value, "a.md", "bg-1") };
		const replaced = withNotePalette(data.value, "a.md", "pal-2");
		expect(getNoteAssignment(replaced, "a.md")).toEqual({
			paletteId: "pal-2",
			backgroundId: "bg-1",
		});
	});

	it("does not mutate the previous structure", () => {
		const base = { version: 1, notes: {} };
		const next = withNotePalette(base, "a.md", "pal-1");
		expect(base.notes).toEqual({});
		expect(next.notes["a.md"]).toEqual({ paletteId: "pal-1", backgroundId: null });
	});

	it("renames a note path and removes deleted paths", () => {
		let data = normalizeNoteAssignments(undefined);
		if (!data.ok) return;
		data = { ...data, value: withNotePalette(data.value, "old/a.md", "pal-1") };
		const renamed = renameNotePath(data.value, "old/a.md", "new/a.md");
		expect(renamed.notes["old/a.md"]).toBeUndefined();
		expect(renamed.notes["new/a.md"]).toEqual({ paletteId: "pal-1", backgroundId: null });
		const removed = removeNotePaths(renamed, ["new/a.md", "missing.md"]);
		expect(removed.notes).toEqual({});
	});

	it("removes references to a deleted record across notes", () => {
		let data = normalizeNoteAssignments(undefined);
		if (!data.ok) return;
		data = { ...data, value: withNotePalette(data.value, "a.md", "pal-dead") };
		data = { ...data, value: withNoteBackground(data.value, "a.md", "bg-live") };
		data = { ...data, value: withNotePalette(data.value, "b.md", "pal-dead") };
		const cleaned = removeRecordReferences(data.value, "palette", "pal-dead");
		expect(getNoteAssignment(cleaned, "a.md")).toEqual({
			paletteId: null,
			backgroundId: "bg-live",
		});
		expect(cleaned.notes["b.md"]).toBeUndefined();
	});

	it("lists assigned paths deterministically", () => {
		let data = normalizeNoteAssignments(undefined);
		if (!data.ok) return;
		data = { ...data, value: withNoteBackground(data.value, "z.md", "bg-1") };
		data = { ...data, value: withNotePalette(data.value, "a.md", "pal-1") };
		expect(listAssignedPaths(data.value)).toEqual(["a.md", "z.md"]);
	});
});
