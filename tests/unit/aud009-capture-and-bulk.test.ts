import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import type { LibraryRecord } from "../../src/features/persistence/types";
import { createUiRuntime } from "../helpers/ui-harness";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

const QUERY = { queryText: "", queryRevision: 0, categoryId: null };

function recordTags(record: LibraryRecord): readonly string[] {
	return "tags" in record ? record.tags : [];
}

function tagsOf(library: MemoryLibraryRepository, id: string): readonly string[] {
	const record = library.get("palette", id);
	return record ? recordTags(record) : [];
}

describe("AUD-009 capture for moveToCategory and updateTags (Task 29 Batch 4)", () => {
	it("captures an object version, undo entry and reversible durable activity for moveToCategory", () => {
		const library = new MemoryLibraryRepository();
		const categoryA = library.createCategory({ name: "A", ownerKind: "palette" });
		const categoryB = library.createCategory({ name: "B", ownerKind: "palette" });
		if (!categoryA.ok || !categoryA.value || !categoryB.ok || !categoryB.value) {
			throw new Error("category fixtures failed");
		}
		const created = library.createPalette({
			name: "Movable",
			categoryId: categoryA.value.id,
		});
		if (!created.ok || !created.value) throw new Error("fixture failed");
		const beforeActivity = library.listActivity().length;

		const moved = library.moveToCategory(
			"palette",
			created.value.id,
			categoryB.value.id,
			created.value.revision,
		);
		expect(moved.ok).toBe(true);

		const versions = library.listObjectVersions("palette", created.value.id);
		expect(versions).toHaveLength(1);
		expect(versions[0]?.source).toBe("edit");
		expect(versions[0]?.record.categoryId).toBe(categoryA.value.id);

		const undoEntries = library.listUndoEntries();
		expect(undoEntries).toHaveLength(1);
		expect(undoEntries[0]?.operation).toBe("move-category");
		expect(undoEntries[0]?.before.categoryId).toBe(categoryA.value.id);
		expect(undoEntries[0]?.after.categoryId).toBe(categoryB.value.id);

		const events = library.listActivity();
		expect(events.length).toBe(beforeActivity + 1);
		expect(events[0]?.operation).toBe("move-category");
		expect(events[0]?.reversible).toBe(true);
		expect(events[0]?.undoRef).toBe(`palette:${created.value.id}`);
	});

	it("undoes and redoes a category move through the durable stacks", () => {
		const library = new MemoryLibraryRepository();
		const categoryA = library.createCategory({ name: "A", ownerKind: "palette" });
		const categoryB = library.createCategory({ name: "B", ownerKind: "palette" });
		if (!categoryA.ok || !categoryA.value || !categoryB.ok || !categoryB.value) {
			throw new Error("category fixtures failed");
		}
		const created = library.createPalette({
			name: "Undoable move",
			categoryId: categoryA.value.id,
		});
		if (!created.ok || !created.value) throw new Error("fixture failed");
		library.moveToCategory("palette", created.value.id, categoryB.value.id, 1);

		const undone = library.undoLast();
		expect(undone.ok).toBe(true);
		expect(library.get("palette", created.value.id)?.categoryId).toBe(categoryA.value.id);
		expect(library.get("palette", created.value.id)?.revision).toBe(3);

		const redone = library.redoNext();
		expect(redone.ok).toBe(true);
		expect(library.get("palette", created.value.id)?.categoryId).toBe(categoryB.value.id);
		expect(library.get("palette", created.value.id)?.revision).toBe(4);
	});

	it("captures updateTags with version, undo entry and reversible activity, and undoes it", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "Tagged" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		const id = created.value.id;

		const tagged = library.updateTags("palette", id, ["alpha", "beta"], 1);
		expect(tagged.ok).toBe(true);
		if (!tagged.ok || !tagged.value) throw new Error("updateTags failed");
		expect(tagged.value.contentHash).not.toBeNull();

		const versions = library.listObjectVersions("palette", id);
		expect(versions).toHaveLength(1);
		if (!versions[0]) throw new Error("version fixture failed");
		expect(recordTags(versions[0].record)).toEqual([]);

		const undone = library.undoLast();
		expect(undone.ok).toBe(true);
		expect(tagsOf(library, id)).toEqual([]);
		expect(library.get("palette", id)?.revision).toBe(3);

		const redone = library.redoNext();
		expect(redone.ok).toBe(true);
		expect(tagsOf(library, id)).toEqual(["alpha", "beta"]);
	});

	it("refuses stale revisions and trashed or missing targets without capture", () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "C", ownerKind: "palette" });
		const foreign = library.createCategory({ name: "F", ownerKind: "background" });
		if (!category.ok || !category.value || !foreign.ok || !foreign.value) {
			throw new Error("category fixtures failed");
		}
		const created = library.createPalette({ name: "Guarded" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		const id = created.value.id;

		const staleMove = library.moveToCategory("palette", id, category.value.id, 99);
		expect(staleMove.ok).toBe(false);
		if (!staleMove.ok) expect(staleMove.code).toBe("REVISION_CONFLICT");
		const staleTags = library.updateTags("palette", id, ["x"], 99);
		expect(staleTags.ok).toBe(false);
		if (!staleTags.ok) expect(staleTags.code).toBe("REVISION_CONFLICT");
		expect(library.listObjectVersions("palette", id)).toHaveLength(0);
		expect(library.listUndoEntries()).toHaveLength(0);

		const missingCategory = library.moveToCategory("palette", id, "cat-missing", 1);
		expect(missingCategory.ok).toBe(false);
		if (!missingCategory.ok) expect(missingCategory.code).toBe("CATEGORY_NOT_FOUND");
		const kindMismatch = library.moveToCategory("palette", id, foreign.value.id, 1);
		expect(kindMismatch.ok).toBe(false);
		if (!kindMismatch.ok) expect(kindMismatch.code).toBe("KIND_MISMATCH");
		expect(library.listObjectVersions("palette", id)).toHaveLength(0);
		expect(library.listUndoEntries()).toHaveLength(0);

		library.trash("palette", id, 1);
		const trashedMove = library.moveToCategory("palette", id, category.value.id, 2);
		expect(trashedMove.ok).toBe(false);
		if (!trashedMove.ok) expect(trashedMove.code).toBe("NOT_FOUND");
		const trashedTags = library.updateTags("palette", id, ["x"], 2);
		expect(trashedTags.ok).toBe(false);
		if (!trashedTags.ok) expect(trashedTags.code).toBe("NOT_FOUND");
		expect(library.listObjectVersions("palette", id)).toHaveLength(0);
		expect(library.listUndoEntries()).toHaveLength(0);
	});

	it("keeps palette and background version histories independent", () => {
		const library = new MemoryLibraryRepository();
		const palette = library.createPalette({ name: "P" });
		const background = library.createBackground({ name: "B" });
		if (!palette.ok || !palette.value || !background.ok || !background.value) {
			throw new Error("fixtures failed");
		}
		library.updateTags("palette", palette.value.id, ["t"], 1);
		expect(library.listObjectVersions("background", background.value.id)).toHaveLength(0);
		library.updateTags("background", background.value.id, ["u"], 1);
		expect(library.listObjectVersions("palette", palette.value.id)).toHaveLength(1);
		expect(library.listObjectVersions("background", background.value.id)).toHaveLength(1);
	});

	it("reports retention in durable activity when version or undo limits drop history", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "Retention" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		const id = created.value.id;

		let revision = created.value.revision;
		for (let i = 0; i < 21; i += 1) {
			const outcome = library.updateTags("palette", id, [`tag-${i}`], revision);
			if (!outcome.ok) throw new Error(`updateTags ${i} failed`);
			if (!outcome.value) throw new Error("updateTags returned no record");
			revision = outcome.value.revision;
		}
		expect(library.listObjectVersions("palette", id)).toHaveLength(20);
		expect(
			library
				.listActivity()
				.some(
					(event) =>
						event.operation === "retention" &&
						event.description.includes("1 oldest version(s) dropped"),
				),
		).toBe(true);

		for (let i = 21; i < 55; i += 1) {
			const outcome = library.updateTags("palette", id, [`tag-${i}`], revision);
			if (!outcome.ok) throw new Error(`updateTags ${i} failed`);
			if (!outcome.value) throw new Error("updateTags returned no record");
			revision = outcome.value.revision;
		}
		expect(library.listUndoEntries()).toHaveLength(50);
		expect(
			library
				.listActivity()
				.some(
					(event) =>
						event.operation === "retention" && event.description.includes("undo"),
				),
		).toBe(true);
	});

	it("keeps capture and undo working after a snapshot round trip (restart)", () => {
		const library = new MemoryLibraryRepository();
		const categoryA = library.createCategory({ name: "A", ownerKind: "palette" });
		const categoryB = library.createCategory({ name: "B", ownerKind: "palette" });
		if (!categoryA.ok || !categoryA.value || !categoryB.ok || !categoryB.value) {
			throw new Error("category fixtures failed");
		}
		const created = library.createPalette({
			name: "Durable",
			categoryId: categoryA.value.id,
		});
		if (!created.ok || !created.value) throw new Error("fixture failed");
		library.moveToCategory("palette", created.value.id, categoryB.value.id, 1);

		const snapshot = library.exportSnapshot();
		const restored = new MemoryLibraryRepository();
		const applied = restored.importSnapshot(snapshot, "replace");
		expect(applied.ok).toBe(true);

		expect(restored.listObjectVersions("palette", created.value.id)).toHaveLength(1);
		const undone = restored.undoLast();
		expect(undone.ok).toBe(true);
		expect(restored.get("palette", created.value.id)?.categoryId).toBe(categoryA.value.id);
	});
});

describe("AUD-009 bulk actions: honest results and no dangling undo entries", () => {
	it("moves a focused object through action.object.move-category and undoes it via the handler", async () => {
		const ui = createUiRuntime();
		const categoryA = ui.library.createCategory({ name: "A", ownerKind: "palette" });
		const categoryB = ui.library.createCategory({ name: "B", ownerKind: "palette" });
		if (!categoryA.ok || !categoryA.value || !categoryB.ok || !categoryB.value) {
			throw new Error("category fixtures failed");
		}
		const created = ui.library.createPalette({
			name: "Action moved",
			categoryId: categoryA.value.id,
		});
		if (!created.ok || !created.value) throw new Error("fixture failed");
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
			categoryId: categoryB.value.id,
		});

		const moved = await ui.dispatcher.dispatch("action.object.move-category", STAGE7_CONTEXT);
		expect(moved.tone).toBe("success");
		expect(ui.library.get("palette", created.value.id)?.categoryId).toBe(categoryB.value.id);

		const undone = await ui.dispatcher.dispatch("action.operation.undo", STAGE7_CONTEXT);
		expect(undone.tone).toBe("success");
		expect(undone.message).toContain("Undone: move-category");
		expect(ui.library.get("palette", created.value.id)?.categoryId).toBe(categoryA.value.id);
	});

	it("bulk move-category reports failures honestly and leaves no dangling undo entries", async () => {
		const ui = createUiRuntime();
		const category = ui.library.createCategory({ name: "Target", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("category fixture failed");
		const first = ui.library.createPalette({ name: "First" });
		const second = ui.library.createPalette({ name: "Second" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("palette fixtures failed");
		}
		ui.selection.toggle({ libraryKind: "palette", id: first.value.id }, QUERY);
		ui.selection.toggle({ libraryKind: "palette", id: second.value.id }, QUERY);
		ui.selection.toggle({ libraryKind: "palette", id: "pal-missing" }, QUERY);
		ui.nav.navigate("selection-mode", {
			libraryKind: "palette",
			categoryId: category.value.id,
		});

		const result = await ui.dispatcher.dispatch("action.category.move-items", STAGE7_CONTEXT);
		expect(result.tone).toBe("warning");
		expect(result.message).toBe("Moved 2, failed 1");
		expect(ui.library.get("palette", first.value.id)?.categoryId).toBe(category.value.id);
		expect(ui.library.get("palette", second.value.id)?.categoryId).toBe(category.value.id);
		expect(ui.library.listUndoEntries()).toHaveLength(2);

		const undone = await ui.dispatcher.dispatch("action.operation.undo", STAGE7_CONTEXT);
		expect(undone.tone).toBe("success");
		expect(ui.library.listUndoEntries()).toHaveLength(1);
	});

	it("bulk tags add with a missing record warns and captures only succeeded items", async () => {
		const ui = createUiRuntime();
		const first = ui.library.createPalette({ name: "Tagged one" });
		const second = ui.library.createPalette({ name: "Tagged two" });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("palette fixtures failed");
		}
		ui.selection.toggle({ libraryKind: "palette", id: first.value.id }, QUERY);
		ui.selection.toggle({ libraryKind: "palette", id: second.value.id }, QUERY);
		ui.selection.toggle({ libraryKind: "palette", id: "pal-missing" }, QUERY);

		const result = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "audit" },
		});
		expect(result.tone).toBe("warning");
		expect(result.message).toBe("Tags add bulk: 2 updated, 1 failed");
		expect(tagsOf(ui.library, first.value.id)).toEqual(["audit"]);
		expect(ui.library.listUndoEntries()).toHaveLength(2);
		expect(
			ui.library
				.listActivity()
				.filter((event) => event.operation === "update-tags" && event.reversible),
		).toHaveLength(2);
	});

	it("successful bulk tags add reports success and is undoable", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Only success" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		ui.selection.toggle({ libraryKind: "palette", id: created.value.id }, QUERY);

		const result = await ui.dispatcher.dispatch("action.selection.tags.add", {
			...STAGE7_CONTEXT,
			input: { tag: "solo" },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toBe("Tags add bulk: 1 updated");
		expect(ui.library.listUndoEntries()).toHaveLength(1);
	});
});

describe("AUD-009 retention indication in Activity History UI", () => {
	it("surfaces retention meta-events on the activity history screen", () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "UI retention" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		let revision = created.value.revision;
		for (let i = 0; i < 21; i += 1) {
			const outcome = ui.library.updateTags(
				"palette",
				created.value.id,
				[`t-${i}`],
				revision,
			);
			if (!outcome.ok || !outcome.value) throw new Error("updateTags fixture failed");
			revision = outcome.value.revision;
		}
		ui.nav.navigate("activity-history");
		ui.renderer.render(ui.root as unknown as HTMLElement);

		expect(ui.root.textContent).toContain("Activity History");
		expect(ui.root.textContent).toContain("retention");
		expect(ui.root.textContent).toContain("oldest version(s) dropped");
	});
});

describe("Cycle04 F04: object.update-metadata real tags persistence", () => {
	it("updates tags with typed input and reports success", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Metadata target" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.setFocusedItem(created.value.id);

		const result = await ui.dispatcher.dispatch("action.object.update-metadata", {
			...STAGE7_CONTEXT,
			input: {
				kind: "palette",
				id: created.value.id,
				revision: created.value.revision,
				tags: ["edu", " exam ", "edu"],
			},
		});
		expect(result.tone).toBe("success");
		const updated = ui.library.get("palette", created.value.id);
		expect(updated && updated.kind === "palette" ? updated.tags : null).toEqual([
			"edu",
			"exam",
		]);
		expect(ui.library.listUndoEntries()).toHaveLength(1);
	});

	it("rejects non-string tags without changing values", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Bad tags" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.setFocusedItem(created.value.id);

		const result = await ui.dispatcher.dispatch("action.object.update-metadata", {
			...STAGE7_CONTEXT,
			input: { tags: [1, 2] },
		});
		expect(result.tone).toBe("warning");
		const unchanged = ui.library.get("palette", created.value.id);
		expect(unchanged && unchanged.kind === "palette" ? unchanged.tags : null).toEqual([]);
	});

	it("without input stays honestly unavailable", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "No input" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.setFocusedItem(created.value.id);

		const result = await ui.dispatcher.dispatch(
			"action.object.update-metadata",
			{
				...STAGE7_CONTEXT,
				input: { kind: "palette", id: created.value.id, revision: created.value.revision },
			},
		);
		expect(result.tone).toBe("warning");
		expect(result.message).toContain("изменений не внесено");
	});
});
