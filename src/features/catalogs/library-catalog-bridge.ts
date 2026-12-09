import type { LibraryRepository } from "../persistence/library-repository";
import type { CatalogItem } from "./types";

/** Project durable library records into Stage 6 catalog items (Palette/Background only). */
export function catalogItemsFromLibrary(library: LibraryRepository): CatalogItem[] {
	const items: CatalogItem[] = [];
	for (const kind of ["palette", "background"] as const) {
		const categoryNames = new Map(
			library.listCategoriesOrdered(kind).map((category) => [category.id, category.name] as const),
		);
		for (const record of library.list(kind)) {
			if (record.kind !== kind) continue;
			items.push({
				ref: { libraryKind: kind, id: record.id },
				name: record.name,
				categoryId: record.categoryId ?? "uncategorized",
				categoryName: record.categoryId ? categoryNames.get(record.categoryId) : undefined,
				tags: record.tags,
				description: record.payload?.description ?? undefined,
				updatedAt: record.updatedAt,
				createdAt: record.createdAt,
				favorite: record.favorite,
				lastOpenedAt: null,
				lastUsedAt: record.lastUsedAt ?? null,
			});
		}
	}
	// Overlay recents open timestamps
	for (const event of library.listRecents()) {
		const item = items.find(
			(entry) => entry.ref.libraryKind === event.kind && entry.ref.id === event.recordId,
		);
		if (item && (item.lastOpenedAt === null || event.at > item.lastOpenedAt)) {
			item.lastOpenedAt = event.at;
		}
	}
	return items;
}
