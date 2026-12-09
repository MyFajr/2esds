import { describe, expect, it } from "vitest";
import { catalogItemsFromLibrary } from "../../src/features/catalogs/library-catalog-bridge";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";

describe("catalogItemsFromLibrary", () => {
	it("projects palette and background without mixing kinds", () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({ name: "P1" });
		library.createBackground({ name: "B1" });
		const items = catalogItemsFromLibrary(library);
		expect(items.filter((item) => item.ref.libraryKind === "palette")).toHaveLength(1);
		expect(items.filter((item) => item.ref.libraryKind === "background")).toHaveLength(1);
	});
});


	it("maps open events to lastOpenedAt and apply events to lastUsedAt", () => {
		const library = new MemoryLibraryRepository();
		const palette = library.createPalette({ name: "Recent and used" });
		expect(palette.ok).toBe(true);
		library.recordRecent({
			kind: "palette",
			recordId: palette.value!.id,
			eventType: "open",
			at: 100,
		});
		library.recordRecent({
			kind: "palette",
			recordId: palette.value!.id,
			eventType: "apply",
			at: 200,
		});
		const item = catalogItemsFromLibrary(library)[0]!;
		expect(item.lastOpenedAt).toBe(100);
		expect(item.lastUsedAt).toBe(200);
	});

	it("projects category names and exact-match tags for relevance search", () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "Vocabulary", ownerKind: "palette" });
		expect(category.ok).toBe(true);
		const palette = library.createPalette({
			name: "Lesson palette",
			categoryId: category.value!.id,
		});
		expect(palette.ok).toBe(true);
		const updated = library.updateTags(
			"palette",
			palette.value!.id,
			["lesson"],
			palette.value!.revision,
		);
		expect(updated.ok).toBe(true);
		const item = catalogItemsFromLibrary(library)[0]!;
		expect(item.categoryName).toBe("Vocabulary");
		expect(item.tags).toEqual(["lesson"]);
	});
