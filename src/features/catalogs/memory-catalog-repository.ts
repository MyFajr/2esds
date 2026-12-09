import { MAX_CATALOG_PAGE_SIZE, DEFAULT_CATALOG_PAGE_SIZE } from "./types";
import type {
	CatalogCategorySummary,
	CatalogCursorPage,
	CatalogCursorQuery,
	CatalogItem,
	CatalogPage,
	CatalogQuery,
} from "./types";

type SortMode =
	| "name"
	| "nameDesc"
	| "updatedAt"
	| "updatedAtOld"
	| "createdAt"
	| "createdAtOld"
	| "lastUsedAt"
	| "lastUsedAtOld"
	| "lastOpenedAt"
	| "default";

interface CursorKey {
	readonly mode: SortMode;
	readonly numeric: number;
	readonly text: string;
	readonly id: string;
	readonly missing: boolean;
	readonly rank: number;
	readonly fingerprint: string;
}

function sortModeFor(input: CatalogQuery | CatalogCursorQuery): SortMode {
	if (input.recentsOnly) return "lastOpenedAt";
	const key = input.sortKey;
	if (
		key === "name" ||
		key === "nameDesc" ||
		key === "updatedAt" ||
		key === "updatedAtOld" ||
		key === "createdAt" ||
		key === "createdAtOld" ||
		key === "lastUsedAt" ||
		key === "lastUsedAtOld" ||
		key === "default"
	) {
		return key;
	}
	return "default";
}

function normalizeSearch(value: string): string {
	return value.normalize("NFKC").trim().toLowerCase();
}

function searchRank(item: CatalogItem, queryText: string): number | null {
	const query = normalizeSearch(queryText);
	if (!query) return 0;
	const name = normalizeSearch(item.name);
	const category = normalizeSearch(item.categoryName ?? "");
	if (name === query) return 0;
	if (category === query) return 1;
	const exactTags = [...(item.tags ?? []), ...(item.keywords ?? [])].some(
		(value) => normalizeSearch(value) === query,
	);
	if (exactTags) return 2;
	const startsWord = (value: string): boolean =>
		value.split(/[\s._/-]+/).some((word) => word.startsWith(query));
	if (startsWord(name) || startsWord(category)) return 3;
	if (name.includes(query)) return 4;
	if (normalizeSearch(item.description ?? "").includes(query)) return 5;
	return null;
}

function cursorFingerprint(input: CatalogQuery | CatalogCursorQuery): string {
	return JSON.stringify({
		libraryKind: input.libraryKind,
		queryText: normalizeSearch(input.queryText),
		categoryId: input.categoryId,
		sortKey: input.sortKey,
		favoritesOnly: Boolean(input.favoritesOnly),
		recentsOnly: Boolean(input.recentsOnly),
		modifiedWithinDays: input.modifiedWithinDays ?? null,
		modifiedFromMs: input.modifiedFromMs ?? null,
		modifiedToMs: input.modifiedToMs ?? null,
	});
}

function numericFor(item: CatalogItem, mode: SortMode): number {
	switch (mode) {
		case "updatedAt":
		case "updatedAtOld":
			return item.updatedAt;
		case "createdAt":
		case "createdAtOld":
			return item.createdAt;
		case "lastUsedAt":
		case "lastUsedAtOld":
			return item.lastUsedAt ?? 0;
		case "lastOpenedAt":
			return item.lastOpenedAt ?? 0;
		case "default":
			return item.updatedAt;
		default:
			return 0;
	}
}

function isDescMode(mode: SortMode): boolean {
	return (
		mode === "default" ||
		mode === "updatedAt" ||
		mode === "createdAt" ||
		mode === "lastUsedAt" ||
		mode === "lastOpenedAt" ||
		mode === "nameDesc"
	);
}

function compareCatalogItems(a: CatalogItem, b: CatalogItem, mode: SortMode): number {
	if (mode === "name" || mode === "nameDesc") {
		const byName =
			mode === "nameDesc" ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
		return byName || a.ref.id.localeCompare(b.ref.id);
	}
	if (mode === "lastUsedAt" || mode === "lastUsedAtOld") {
		const aMissing = a.lastUsedAt === null;
		const bMissing = b.lastUsedAt === null;
		if (aMissing !== bMissing) {
			// Unknown timestamps remain unknown: last-used recent puts them last,
			// last-used old puts them first.
			return mode === "lastUsedAt" ? (aMissing ? 1 : -1) : aMissing ? -1 : 1;
		}
	}
	const na = numericFor(a, mode);
	const nb = numericFor(b, mode);
	const byNumber = isDescMode(mode) ? nb - na : na - nb;
	if (byNumber !== 0) return byNumber;
	const byName = a.name.localeCompare(b.name);
	return byName || a.ref.id.localeCompare(b.ref.id);
}

function encodeCursor(key: CursorKey): string {
	const payload = JSON.stringify({
		m: key.mode,
		n: key.numeric,
		t: key.text,
		i: key.id,
		z: key.missing,
		r: key.rank,
		q: key.fingerprint,
	});
	return encodeURIComponent(payload);
}

function decodeCursor(cursor: string): CursorKey | null {
	try {
		const raw = JSON.parse(decodeURIComponent(cursor)) as {
			m?: unknown;
			n?: unknown;
			t?: unknown;
			i?: unknown;
			z?: unknown;
			r?: unknown;
			q?: unknown;
		};
		const modes: SortMode[] = [
			"name",
			"nameDesc",
			"updatedAt",
			"updatedAtOld",
			"createdAt",
			"createdAtOld",
			"lastUsedAt",
			"lastUsedAtOld",
			"lastOpenedAt",
			"default",
		];
		if (
			typeof raw.m !== "string" ||
			!modes.includes(raw.m as SortMode) ||
			typeof raw.n !== "number" ||
			!Number.isFinite(raw.n) ||
			typeof raw.t !== "string" ||
			typeof raw.i !== "string" ||
			(raw.z !== undefined && typeof raw.z !== "boolean") ||
			typeof raw.r !== "number" ||
			!Number.isFinite(raw.r) ||
			typeof raw.q !== "string"
		) {
			return null;
		}
		return {
			mode: raw.m as SortMode,
			numeric: raw.n,
			text: raw.t,
			id: raw.i,
			missing: raw.z === true,
			rank: raw.r,
			fingerprint: raw.q,
		};
	} catch {
		return null;
	}
}

/** Fixture-backed in-memory catalog — not Stage 7 persistence. */
export class MemoryCatalogRepository {
	private readonly items: CatalogItem[];
	private readonly queryCache = new Map<
		string,
		{ readonly revision: number; readonly items: CatalogItem[] }
	>();
	private readonly categorySummaryCache = new Map<
		string,
		{ readonly revision: number; readonly items: readonly CatalogCategorySummary[] }
	>();
	private revision = 1;

	constructor(seed: readonly CatalogItem[] = []) {
		this.items = seed.map((item) => ({ ...item }));
	}

	private invalidateCaches(): void {
		this.queryCache.clear();
		this.categorySummaryCache.clear();
	}

	query(input: CatalogQuery): CatalogPage {
		const list = this.filteredAndSorted(input);
		const totalCount = list.length;
		const pageSize = Math.min(Math.max(1, input.pageSize), MAX_CATALOG_PAGE_SIZE);
		const pageCount = totalCount === 0 ? 0 : Math.ceil(totalCount / pageSize);
		const maxIndex = Math.max(0, pageCount - 1);
		const pageIndex = Math.min(Math.max(0, input.pageIndex), maxIndex);
		const start = pageIndex * pageSize;
		const pageItems = list.slice(start, start + pageSize);
		let status: CatalogPage["status"] = "ok";
		if (totalCount === 0) status = "empty";
		else if (input.pageIndex > maxIndex) status = "out-of-range";
		return {
			query: input,
			items: pageItems,
			totalCount,
			queryRevision: this.revision,
			status,
			pageIndex,
			pageCount,
		};
	}

	/**
	 * Keyset cursor continuation over the same deterministic filter/sort as query().
	 * Pages remain gap-free and duplicate-free even when items are inserted or
	 * removed between continuation requests; an invalid cursor is reported as
	 * "out-of-range" instead of silently restarting the scan.
	 */
	queryWithCursor(input: CatalogCursorQuery): CatalogCursorPage {
		const list = this.filteredAndSorted(input);
		const mode = sortModeFor(input);
		const cursor = input.cursor ?? null;
		let start = 0;
		let status: CatalogPage["status"] = cursor === null ? "ok" : "out-of-range";
		if (cursor !== null) {
			const key = decodeCursor(cursor);
			if (
				key === null ||
				key.mode !== mode ||
				key.fingerprint !== cursorFingerprint(input)
			) {
				return {
					query: input,
					items: [],
					totalCount: list.length,
					queryRevision: this.revision,
					status: "out-of-range",
					nextCursor: null,
				};
			}
			start = this.findCursorStart(list, key, mode, input.queryText);
			if (start === -1) {
				return {
					query: input,
					items: [],
					totalCount: list.length,
					queryRevision: this.revision,
					status: "ok",
					nextCursor: null,
				};
			}
			status = "ok";
		}
		if (list.length === 0) status = "empty";
		const pageSize = Math.min(Math.max(1, input.pageSize), MAX_CATALOG_PAGE_SIZE);
		const pageItems = list.slice(start, start + pageSize);
		const nextCursor =
			start + pageSize < list.length && pageItems.length > 0
				? encodeCursor(
					this.cursorKeyOf(
						pageItems[pageItems.length - 1]!,
						mode,
						input.queryText,
						cursorFingerprint(input),
					),
				)
				: null;
		return {
			query: input,
			items: pageItems,
			totalCount: list.length,
			queryRevision: this.revision,
			status,
			nextCursor,
		};
	}

	private findCursorStart(
		list: readonly CatalogItem[],
		key: CursorKey,
		mode: SortMode,
		queryText: string,
	): number {
		let low = 0;
		let high = list.length;
		while (low < high) {
			const middle = low + Math.floor((high - low) / 2);
			if (this.isAfterCursor(list[middle]!, key, mode, queryText)) high = middle;
			else low = middle + 1;
		}
		return low < list.length ? low : -1;
	}

	private isAfterCursor(
		item: CatalogItem,
		key: CursorKey,
		mode: SortMode,
		queryText: string,
	): boolean {
		const rank = searchRank(item, queryText) ?? Number.POSITIVE_INFINITY;
		if (rank !== key.rank) return rank > key.rank;
		if (mode === "name" || mode === "nameDesc") {
			const byName =
				mode === "nameDesc"
					? key.text.localeCompare(item.name)
					: item.name.localeCompare(key.text);
			return byName > 0 || (byName === 0 && item.ref.id > key.id);
		}
		if (mode === "lastUsedAt" || mode === "lastUsedAtOld") {
			const missing = item.lastUsedAt === null;
			if (missing !== key.missing) {
				return mode === "lastUsedAt" ? missing : !missing;
			}
		}
		const numeric = numericFor(item, mode);
		if (numeric !== key.numeric) {
			return isDescMode(mode) ? numeric < key.numeric : numeric > key.numeric;
		}
		const byName = item.name.localeCompare(key.text);
		return byName > 0 || (byName === 0 && item.ref.id > key.id);
	}

	private cursorKeyOf(
		item: CatalogItem,
		mode: SortMode,
		queryText: string,
		fingerprint: string,
	): CursorKey {
		return {
			mode,
			numeric: numericFor(item, mode),
			text: item.name,
			id: item.ref.id,
			missing:
				(mode === "lastUsedAt" || mode === "lastUsedAtOld") && item.lastUsedAt === null,
			rank: searchRank(item, queryText) ?? Number.POSITIVE_INFINITY,
			fingerprint,
		};
	}

	private filteredAndSorted(input: CatalogQuery | CatalogCursorQuery): CatalogItem[] {
		const cacheKey = cursorFingerprint(input);
		const cached = this.queryCache.get(cacheKey);
		if (cached?.revision === this.revision) {
			this.queryCache.delete(cacheKey);
			this.queryCache.set(cacheKey, cached);
			return cached.items;
		}
		const normalized = normalizeSearch(input.queryText);
		let list = this.items.filter((item) => item.ref.libraryKind === input.libraryKind);
		if (input.categoryId) {
			list = list.filter((item) => item.categoryId === input.categoryId);
		}
		if (input.favoritesOnly) {
			list = list.filter((item) => item.favorite);
		}
		if (input.recentsOnly) {
			list = list.filter((item) => item.lastOpenedAt !== null);
		}
		if (
			input.modifiedWithinDays === 1 ||
			input.modifiedWithinDays === 7 ||
			input.modifiedWithinDays === 30
		) {
			const cutoff = Date.now() - input.modifiedWithinDays * 24 * 60 * 60 * 1000;
			list = list.filter((item) => item.updatedAt >= cutoff);
		} else if (input.modifiedFromMs !== undefined || input.modifiedToMs !== undefined) {
			const fromMs = input.modifiedFromMs;
			if (fromMs !== undefined) {
				list = list.filter((item) => item.updatedAt >= fromMs);
			}
			const toMs = input.modifiedToMs;
			if (toMs !== undefined) {
				list = list.filter((item) => item.updatedAt <= toMs);
			}
		}
		const mode = sortModeFor(input);
		if (normalized) {
			const ranked: Array<{ item: CatalogItem; rank: number }> = [];
			for (const item of list) {
				const rank = searchRank(item, normalized);
				if (rank !== null) ranked.push({ item, rank });
			}
			return ranked
				.sort(
					(a, b) =>
						a.rank - b.rank || compareCatalogItems(a.item, b.item, mode),
				)
				.map((entry) => entry.item);
		}
		const sorted = [...list].sort((a, b) => compareCatalogItems(a, b, mode));
		this.queryCache.set(cacheKey, { revision: this.revision, items: sorted });
		while (this.queryCache.size > 24) {
			const oldestKey = this.queryCache.keys().next().value;
			if (oldestKey === undefined) break;
			this.queryCache.delete(oldestKey);
		}
		return sorted;
	}

	/**
	 * Reads the complete matching snapshot in bounded pages.
	 * Used only when a caller explicitly needs the full query scope (for example Select All).
	 * It never mounts the full result set in the DOM.
	 */
	queryAll(input: CatalogQuery): {
		items: readonly CatalogItem[];
		queryRevision: number;
		totalCount: number;
		complete: boolean;
	} {
		const pageSize = DEFAULT_CATALOG_PAGE_SIZE;
		const first = this.query({ ...input, pageIndex: 0, pageSize });
		const items: CatalogItem[] = [...first.items];
		for (let pageIndex = 1; pageIndex < first.pageCount; pageIndex += 1) {
			const page = this.query({ ...input, pageIndex, pageSize });
			if (
				page.queryRevision !== first.queryRevision ||
				page.totalCount !== first.totalCount
			) {
				return {
					items: [],
					queryRevision: page.queryRevision,
					totalCount: page.totalCount,
					complete: false,
				};
			}
			items.push(...page.items);
		}
		return {
			items,
			queryRevision: first.queryRevision,
			totalCount: first.totalCount,
			complete: items.length === first.totalCount,
		};
	}

	/** Category identities with per-category counts, without materializing category items. */
	listCategorySummaries(
		libraryKind: CatalogItem["ref"]["libraryKind"],
	): readonly CatalogCategorySummary[] {
		const cached = this.categorySummaryCache.get(libraryKind);
		if (cached?.revision === this.revision) return cached.items;
		const counts = new Map<string, number>();
		for (const item of this.items) {
			if (item.ref.libraryKind !== libraryKind) continue;
			counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
		}
		const summaries = [...counts.entries()]
			.map(([categoryId, itemCount]) => ({ categoryId, itemCount }))
			.sort((a, b) => a.categoryId.localeCompare(b.categoryId));
		this.categorySummaryCache.set(libraryKind, {
			revision: this.revision,
			items: summaries,
		});
		return summaries;
	}

	getById(libraryKind: CatalogItem["ref"]["libraryKind"], id: string): CatalogItem | null {
		return (
			this.items.find((item) => item.ref.libraryKind === libraryKind && item.ref.id === id) ??
			null
		);
	}

	setFavorite(
		libraryKind: CatalogItem["ref"]["libraryKind"],
		id: string,
		favorite: boolean,
	): boolean {
		const item = this.items.find(
			(entry) => entry.ref.libraryKind === libraryKind && entry.ref.id === id,
		);
		if (!item) return false;
		item.favorite = favorite;
		this.invalidateCaches();
		this.revision += 1;
		return true;
	}

	replaceAll(items: readonly CatalogItem[]): void {
		this.items.length = 0;
		this.items.push(...items.map((item) => ({ ...item })));
		this.invalidateCaches();
		this.revision += 1;
	}

	markOpened(
		libraryKind: CatalogItem["ref"]["libraryKind"],
		id: string,
		at = Date.now(),
	): boolean {
		const item = this.items.find(
			(entry) => entry.ref.libraryKind === libraryKind && entry.ref.id === id,
		);
		if (!item) return false;
		item.lastOpenedAt = at;
		this.invalidateCaches();
		this.revision += 1;
		return true;
	}

	markUsed(
		libraryKind: CatalogItem["ref"]["libraryKind"],
		id: string,
		at = Date.now(),
	): boolean {
		const item = this.items.find(
			(entry) => entry.ref.libraryKind === libraryKind && entry.ref.id === id,
		);
		if (!item) return false;
		item.lastUsedAt = at;
		this.invalidateCaches();
		this.revision += 1;
		return true;
	}
}

export function createDemoCatalogSeed(): CatalogItem[] {
	const now = Date.UTC(2026, 0, 1);
	const seed: CatalogItem[] = [];
	for (let i = 1; i <= 24; i += 1) {
		seed.push({
			ref: { libraryKind: "palette", id: `pal-${i}` },
			name: `Palette ${i}`,
			categoryId: i % 2 === 0 ? "grammar" : "vocab",
			updatedAt: now + i,
			createdAt: now + i * 2,
			favorite: i % 5 === 0,
			lastOpenedAt: i % 3 === 0 ? now + i * 10 : null,
			lastUsedAt: i % 3 === 0 ? now + i * 10 : null,
		});
		seed.push({
			ref: { libraryKind: "background", id: `bg-${i}` },
			name: `Background ${i}`,
			categoryId: i % 2 === 0 ? "soft" : "strong",
			updatedAt: now + i,
			createdAt: now + i * 2,
			favorite: i % 7 === 0,
			lastOpenedAt: i % 4 === 0 ? now + i * 10 : null,
			lastUsedAt: i % 4 === 0 ? now + i * 10 : null,
		});
	}
	return seed;
}
