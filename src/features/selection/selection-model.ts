import type { CatalogItemRef, CategoryRef } from "../catalogs/types";
import type { LibraryKind } from "../navigation/types";
import type { BulkItemResult, OperationReport, QueryScope, SelectionMode } from "./types";

export interface SelectionSnapshot {
	readonly libraryKind: LibraryKind;
	readonly queryText: string;
	readonly queryRevision: number;
	readonly categoryId: string | null;
	readonly mode: SelectionMode;
	readonly explicitIds: ReadonlySet<string>;
	/** True when select-all captured the full matching id set (may exceed DOM page). */
	readonly completeScope: boolean;
}

/** Separate category scope; never shares IDs or semantics with item selection. */
export interface CategorySelectionSnapshot {
	readonly libraryKind: LibraryKind;
	readonly selectedIds: ReadonlySet<string>;
}

export class SelectionModel {
	private snapshot: SelectionSnapshot | null = null;
	private categorySnapshot: CategorySelectionSnapshot | null = null;
	private operationSeq = 0;

	getSnapshot(): SelectionSnapshot | null {
		return this.snapshot;
	}

	getCategorySnapshot(): CategorySelectionSnapshot | null {
		return this.categorySnapshot;
	}

	clearCategorySelection(): void {
		this.categorySnapshot = null;
	}

	/** Toggle a CategoryRef in its own kind-scoped selection, independent of items. */
	toggleCategory(ref: CategoryRef): void {
		if (!this.categorySnapshot || this.categorySnapshot.libraryKind !== ref.libraryKind) {
			this.categorySnapshot = {
				libraryKind: ref.libraryKind,
				selectedIds: new Set([ref.id]),
			};
			return;
		}
		const selectedIds = new Set(this.categorySnapshot.selectedIds);
		if (selectedIds.has(ref.id)) selectedIds.delete(ref.id);
		else selectedIds.add(ref.id);
		this.categorySnapshot =
			selectedIds.size === 0 ? null : { libraryKind: ref.libraryKind, selectedIds };
	}

	isCategorySelected(ref: CategoryRef): boolean {
		return (
			this.categorySnapshot?.libraryKind === ref.libraryKind &&
			this.categorySnapshot.selectedIds.has(ref.id)
		);
	}

	clear(): void {
		this.snapshot = null;
	}

	/** Selection is bound to a query snapshot — true when UI query no longer matches. */
	isStaleFor(query: QueryScope): boolean {
		if (!this.snapshot) return false;
		return (
			this.snapshot.queryText !== query.queryText ||
			this.snapshot.queryRevision !== query.queryRevision ||
			this.snapshot.categoryId !== query.categoryId
		);
	}

	canInvert(): boolean {
		return Boolean(this.snapshot?.completeScope);
	}

	toggle(ref: CatalogItemRef, query: QueryScope): void {
		if (this.snapshot && this.snapshot.libraryKind !== ref.libraryKind) {
			// Never mix Palette and Background selection.
			this.snapshot = null;
		}
		if (!this.snapshot || this.isStaleFor(query)) {
			this.snapshot = {
				libraryKind: ref.libraryKind,
				queryText: query.queryText,
				queryRevision: query.queryRevision,
				categoryId: query.categoryId,
				mode: "explicit",
				explicitIds: new Set([ref.id]),
				completeScope: false,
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
			completeScope: false,
		};
		if (next.size === 0) this.snapshot = null;
	}

	selectAllQuery(libraryKind: LibraryKind, query: QueryScope, allIds: readonly string[]): void {
		this.snapshot = {
			libraryKind,
			queryText: query.queryText,
			queryRevision: query.queryRevision,
			categoryId: query.categoryId,
			mode: "query-all",
			explicitIds: new Set(allIds),
			completeScope: true,
		};
	}

	/**
	 * Invert requires complete query scope (select-all or known full id set).
	 * Returns false when invert is disabled.
	 */
	invert(allMatchingIds: readonly string[], query: QueryScope): boolean {
		if (!this.snapshot?.completeScope || this.isStaleFor(query)) return false;
		const current = this.snapshot.explicitIds;
		const inverted = allMatchingIds.filter((id) => !current.has(id));
		this.snapshot = {
			...this.snapshot,
			mode: "explicit",
			explicitIds: new Set(inverted),
			completeScope: true,
		};
		if (inverted.length === 0) this.snapshot = null;
		return true;
	}

	count(): number {
		return this.snapshot?.explicitIds.size ?? 0;
	}

	isSelected(ref: CatalogItemRef): boolean {
		if (!this.snapshot) return false;
		if (this.snapshot.libraryKind !== ref.libraryKind) return false;
		return this.snapshot.explicitIds.has(ref.id);
	}

	/** Reject cross-kind category moves (Palette ⟂ Background). */
	assertMoveKind(targetLibraryKind: LibraryKind): { ok: true } | { ok: false; reason: string } {
		if (!this.snapshot) return { ok: false, reason: "No selection" };
		if (this.snapshot.libraryKind !== targetLibraryKind) {
			return {
				ok: false,
				reason: `Cannot move ${this.snapshot.libraryKind} selection into ${targetLibraryKind} category`,
			};
		}
		return { ok: true };
	}

	/**
	 * Session-only bulk favorite toggle — Stage 7 owns durable writes.
	 * Produces a full OperationReport (partial-safe).
	 */
	bulkTrashSession(
		actionId: string,
		apply: (id: string) => "succeeded" | "unchanged" | "failed" | "skipped",
	): OperationReport {
		const operationId = `op-${++this.operationSeq}`;
		const snap = this.snapshot;
		if (!snap) {
			return {
				operationId,
				actionId,
				libraryKind: "palette",
				attempted: 0,
				succeeded: 0,
				unchanged: 0,
				skipped: 0,
				failed: 0,
				cancelled: 0,
				items: [],
				outcomeUnknown: false,
			};
		}
		const items: BulkItemResult[] = [];
		let succeeded = 0;
		let unchanged = 0;
		let failed = 0;
		let skipped = 0;
		for (const id of snap.explicitIds) {
			let status: ReturnType<typeof apply>;
			try {
				status = apply(id);
			} catch {
				status = "failed";
			}
			items.push({
				id,
				status,
				...(status === "failed" ? { reason: "Session operation failed." } : {}),
			});
			if (status === "succeeded") succeeded += 1;
			else if (status === "unchanged") unchanged += 1;
			else if (status === "skipped") skipped += 1;
			else failed += 1;
		}
		return {
			operationId,
			actionId,
			libraryKind: snap.libraryKind,
			attempted: items.length,
			succeeded,
			unchanged,
			skipped,
			failed,
			cancelled: 0,
			items,
			outcomeUnknown: false,
		};
	}

	bulkFavoriteSession(
		actionId: string,
		apply: (id: string) => "succeeded" | "unchanged" | "failed",
	): OperationReport {
		const operationId = `op-${++this.operationSeq}`;
		const snap = this.snapshot;
		if (!snap) {
			return {
				operationId,
				actionId,
				libraryKind: "palette",
				attempted: 0,
				succeeded: 0,
				unchanged: 0,
				skipped: 0,
				failed: 0,
				cancelled: 0,
				items: [],
				outcomeUnknown: false,
			};
		}
		const items: BulkItemResult[] = [];
		let succeeded = 0;
		let unchanged = 0;
		let failed = 0;
		for (const id of snap.explicitIds) {
			let status: ReturnType<typeof apply>;
			try {
				status = apply(id);
			} catch {
				status = "failed";
			}
			items.push({
				id,
				status,
				...(status === "failed" ? { reason: "Session operation failed." } : {}),
			});
			if (status === "succeeded") succeeded += 1;
			else if (status === "unchanged") unchanged += 1;
			else failed += 1;
		}
		return {
			operationId,
			actionId,
			libraryKind: snap.libraryKind,
			attempted: items.length,
			succeeded,
			unchanged,
			skipped: 0,
			failed,
			cancelled: 0,
			items,
			outcomeUnknown: false,
		};
	}
}
