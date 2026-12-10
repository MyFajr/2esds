import type { LibraryRepository } from "../persistence/library-repository";
import type { CatalogItem } from "./types";

/** Project durable library records into Stage 6 catalog items (Palette/Background only). */
export function catalogItemsFromLibrary(library: LibraryRepository): CatalogItem[] {
	const items: CatalogItem[] = [];
	const latestOpenedAt = new Map<string, number>();
	for (const event of library.listRecents()) {
		if (event.eventType !== "open") continue;
		const key = `${event.kind}\u0000${event.recordId}`;
		const current = latestOpenedAt.get(key);
		if (current === undefined || event.at > current) latestOpenedAt.set(key, event.at);
	}

	for (const kind of ["palette", "background"] as const) {
		const categoryNames = new Map(
			library
				.listCategoriesOrdered(kind)
				.map((category) => [category.id, category.name] as const),
		);
		for (const record of library.list(kind)) {
			if (record.kind !== kind) continue;
			const recentKey = `${kind}\u0000${record.id}`;
			const categoryName = record.categoryId
				? categoryNames.get(record.categoryId)
				: undefined;
			const description = record.payload?.description;
			items.push({
				ref: { libraryKind: kind, id: record.id },
				name: record.name,
				categoryId: record.categoryId ?? "uncategorized",
				...(categoryName !== undefined ? { categoryName } : {}),
				tags: record.tags,
				...(description !== undefined ? { description } : {}),
				updatedAt: record.updatedAt,
				createdAt: record.createdAt,
				favorite: record.favorite,
				lastOpenedAt: latestOpenedAt.get(recentKey) ?? null,
				lastUsedAt: record.lastUsedAt ?? null,
			});
		}
	}
	return items;
}
