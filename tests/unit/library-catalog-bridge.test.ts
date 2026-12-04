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
