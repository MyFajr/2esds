import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	extractNoteAssignments,
	loadLibraryFromPluginData,
	saveLibraryToPluginData,
	saveNoteAssignmentsToPluginData,
	type PluginDataHost,
} from "../../../src/features/persistence/plugin-data-adapter";
import {
	normalizeNoteAssignments,
	withNotePalette,
	type NoteAssignmentsData,
} from "../../../src/features/styling/note-assignments";

class FakeHost implements PluginDataHost {
	data: unknown = null;
	async loadData(): Promise<unknown> {
		return this.data;
	}
	async saveData(data: unknown): Promise<void> {
		this.data = data;
	}
}

function emptyAssignments(): NoteAssignmentsData {
	const normalized = normalizeNoteAssignments(undefined);
	if (!normalized.ok) throw new Error("unreachable");
	return normalized.value;
}

describe("note assignments persistence", () => {
	it("round-trips assignments through plugin data", async () => {
		const host = new FakeHost();
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/today.md", "palette-1");
		saved = withNotePalette(saved, "notes/today.md", "palette-2");
		const result = await saveNoteAssignmentsToPluginData(host, saved);
		expect(result.ok).toBe(true);
		const extracted = extractNoteAssignments(await host.loadData());
		expect(extracted).toEqual(saved);
	});

	it("saves the library after assignments without generation conflicts", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		const savedLibrary = await saveLibraryToPluginData(host, repo);
		expect(savedLibrary.ok).toBe(true);

		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/today.md", "palette-1");
		const assignmentsResult = await saveNoteAssignmentsToPluginData(host, saved);
		expect(assignmentsResult.ok).toBe(true);

		repo.createPalette({ name: "Added later" });
		const secondSave = await saveLibraryToPluginData(host, repo);
		expect(secondSave.ok).toBe(true);

		const reloaded = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, reloaded);
		expect(load.ok).toBe(true);
		expect(reloaded.list("palette").map((record) => record.name)).toEqual(["Added later"]);
	});

	it("keeps note assignments when the library envelope is saved", async () => {
		const host = new FakeHost();
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/today.md", "palette-1");
		saved = withNotePalette(saved, "notes/other.md", "palette-2");
		const assignmentsResult = await saveNoteAssignmentsToPluginData(host, saved);
		expect(assignmentsResult.ok).toBe(true);

		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Persisted" });
		const libraryResult = await saveLibraryToPluginData(host, repo);
		expect(libraryResult.ok).toBe(true);

		const extracted = extractNoteAssignments(await host.loadData());
		expect(extracted).toEqual(saved);
	});

	it("rejects assignment saves when the existing envelope generation is invalid", async () => {
		const host = new FakeHost();
		host.data = {
			generation: 4,
			generationHash: "not-a-valid-hash",
			library: {},
		};
		const result = await saveNoteAssignmentsToPluginData(host, emptyAssignments());
		expect(result.ok).toBe(false);
		expect(result.code).toBe("GENERATION_INVALID");
	});
});
