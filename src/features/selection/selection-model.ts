import type { LibraryKind } from "../navigation/types";
import type { CatalogItemRef } from "../catalogs/types";

export interface SelectionSnapshot {
	readonly libraryKind: LibraryKind;
	readonly queryText: string;
	readonly queryRevision: number;
	readonly categoryId: string | null;
	/** Full query ids when select-all used; otherwise explicit refs only. */
	readonly mode: "explicit" | "query-all";
	readonly explicitIds: ReadonlySet<string>;
}

export class SelectionModel {
	private snapshot: SelectionSnapshot | null = null;

	getSnapshot(): SelectionSnapshot | null {
		return this.snapshot;
	}

	clear(): void {
		this.snapshot = null;
	}

	toggle(
		ref: CatalogItemRef,
		query: { queryText: string; queryRevision: number; categoryId: string | null },
	): void {
		if (this.snapshot && this.snapshot.libraryKind !== ref.libraryKind) {
			// Never mix Palette and Background selection.
			this.snapshot = null;
		}
		if (
			!this.snapshot ||
			this.snapshot.queryRevision !== query.queryRevision ||
			this.snapshot.queryText !== query.queryText ||
			this.snapshot.categoryId !== query.categoryId
		) {
			this.snapshot = {
				libraryKind: ref.libraryKind,
				queryText: query.queryText,
				queryRevision: query.queryRevision,
				categoryId: query.categoryId,
				mode: "explicit",
				explicitIds: new Set([ref.id]),
			};
			return;
		}
		const next = new Set(this.snapshot.explicitIds);
		if (next.has(ref.id)) next.delete(ref.id);
		else next.add(ref.id);
		this.snapshot = {
			...this.snapshot,
			mode: "explicit",
			explicitIds: next,
		};
		if (next.size === 0) this.snapshot = null;
	}

	selectAllQuery(
		libraryKind: LibraryKind,
		query: { queryText: string; queryRevision: number; categoryId: string | null },
		allIds: readonly string[],
	): void {
		this.snapshot = {
			libraryKind,
			queryText: query.queryText,
			queryRevision: query.queryRevision,
			categoryId: query.categoryId,
			mode: "query-all",
			explicitIds: new Set(allIds),
		};
	}

	count(): number {
		return this.snapshot?.explicitIds.size ?? 0;
	}

	isSelected(ref: CatalogItemRef): boolean {
		if (!this.snapshot) return false;
		if (this.snapshot.libraryKind !== ref.libraryKind) return false;
		return this.snapshot.explicitIds.has(ref.id);
	}
}
