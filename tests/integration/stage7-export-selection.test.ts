import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { selectLibraryExportRecords } from "../../src/features/persistence/package-format";

describe("Stage 7 export selection", () => {
	it("exports selected Palette records with their category dependency", () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "Study", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Palette category fixture failed");
		const first = library.createPalette({ name: "First", categoryId: category.value.id });
		const second = library.createPalette({ name: "Second", categoryId: category.value.id });
		if (!first.ok || !first.value || !second.ok || !second.value) {
			throw new Error("Palette fixtures failed");
		}

		const records = selectLibraryExportRecords(library.exportSnapshot().records, {
			ownerKind: "palette",
			selectedKeys: [`palette:${first.value.id}`],
		});

		expect(records.map((record) => `${record.kind}:${record.id}`)).toEqual([
			`category:${category.value.id}`,
			`palette:${first.value.id}`,
		]);
	});

	it("does not mix Background records into a Palette export", () => {
		const library = new MemoryLibraryRepository();
		const palette = library.createPalette({ name: "Palette item" });
		const background = library.createBackground({ name: "Background item" });
		if (!palette.ok || !palette.value || !background.ok || !background.value) {
			throw new Error("Library fixtures failed");
		}

		const records = selectLibraryExportRecords(library.exportSnapshot().records, {
			ownerKind: "palette",
			selectedKeys: [
				`palette:${palette.value.id}`,
					`background:${background.value.id}`,
			],
		});

		expect(records).toHaveLength(1);
		expect(records[0]?.kind).toBe("palette");
	});

	it("clears a category cover reference when its cover item is not exported", () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "Study", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("Category fixture failed");
		const item = library.createPalette({ name: "Cover", categoryId: category.value.id });
		if (!item.ok || !item.value) throw new Error("Palette fixture failed");
		const linked = library.setCategoryCover(category.value.id, item.value.id, category.value.revision);
		if (!linked.ok) throw new Error("Category cover fixture failed");

		const records = selectLibraryExportRecords(library.exportSnapshot().records, {
			ownerKind: "palette",
			selectedKeys: [`category:${category.value.id}`],
		});
		const exportedCategory = records.find((record) => record.kind === "category");

		expect(exportedCategory?.kind).toBe("category");
		if (exportedCategory?.kind === "category") {
			expect(exportedCategory.coverItemId).toBeNull();
		}
	});
});
