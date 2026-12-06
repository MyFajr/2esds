import {
	defaultLibraryPreferences,
	CURRENT_SCHEMA_VERSION,
	type LibraryRecord,
	type RecentEvent,
	type TrashRecord,
} from "./types";
import { libraryRecordContentHash } from "./package-format";
import type { LibrarySnapshot } from "./library-repository";

export interface Migration {
	readonly from: number;
	readonly to: number;
	readonly id: string;
	migrate(snapshot: LibrarySnapshot): LibrarySnapshot;
}

/** Ordered migration chain — each step advances schemaVersion by 1. */
export const MIGRATIONS: readonly Migration[] = [
	// v0 → v1: ensure trashedAt/favorite fields exist on records.
	{
		from: 0,
		to: 1,
		id: "2026-12-04-normalize-meta",
		migrate(snapshot) {
			const records: LibraryRecord[] = snapshot.records.map((record) => {
				const base = {
					...record,
					favorite: record.favorite ?? false,
					trashedAt: record.trashedAt ?? null,
					schemaVersion: 1,
				};
				if (record.kind === "palette" || record.kind === "background") {
					const maybeTags = (record as { tags?: unknown }).tags;
					const tags = Array.isArray(maybeTags)
						? maybeTags.filter((tag): tag is string => typeof tag === "string")
						: [];
					return { ...base, tags };
				}
				if (record.kind === "category") {
					return {
						...base,
						isPinned: record.isPinned ?? false,
						pinOrder: record.pinOrder ?? 0,
						isHidden: record.isHidden ?? false,
						coverItemId: record.coverItemId ?? null,
					};
				}
				return base;
			});
			const recents: RecentEvent[] = snapshot.recents.map((event) => ({ ...event }));
			return { ...snapshot, schemaVersion: 1, records, recents };
		},
	},
	{
		from: 1,
		to: 2,
		id: "2026-12-06-library-schema-v2",
		migrate(snapshot) {
			const records = snapshot.records.map((record, index) => {
				const common = {
					...record,
					lastUsedAt: record.lastUsedAt ?? null,
					contentHash: record.contentHash ?? libraryRecordContentHash(record),
					importProvenance: record.importProvenance ?? null,
					schemaVersion: 2,
				};
				if (record.kind === "category") {
					return {
						...common,
						isHiddenFromQuickBar:
							record.isHiddenFromQuickBar ?? record.isHidden ?? false,
						coverMode:
							record.coverMode ??
							(record.coverItemId
								? ("user-selected" as const)
								: ("automatic" as const)),
					};
				}
				return { ...common, itemOrder: record.itemOrder ?? index };
			}) as LibraryRecord[];
			const trashRecords: readonly TrashRecord[] =
				snapshot.trashRecords ??
				records
					.filter((record) => record.trashedAt !== null)
					.map((record) => ({
						id: `trash-migrated-${record.kind}-${record.id}`,
						recordKind: record.kind,
						recordId: record.id,
						record,
						originalCategoryId: record.categoryId,
						originalOrder:
							record.kind === "category" ? record.order : (record.itemOrder ?? null),
						deletedAt: record.trashedAt ?? 0,
						operationId: "migration-v1",
						relatedRecordIds: [],
						dependencyPolicy: "keep",
					}));
			return {
				...snapshot,
				schemaVersion: 2,
				records,
				preferences: snapshot.preferences ?? defaultLibraryPreferences(),
				trashRecords,
				activityEvents: snapshot.activityEvents ?? [],
			};
		},
	},
];

export function migrateSnapshot(
	snapshot: LibrarySnapshot,
):
	| { ok: true; value: LibrarySnapshot; applied: string[] }
	| { ok: false; code: string; message: string } {
	if (snapshot.schemaVersion > CURRENT_SCHEMA_VERSION) {
		return {
			ok: false,
			code: "SCHEMA_TOO_NEW",
			message: "Snapshot newer than runtime",
		};
	}
	let current = snapshot;
	const applied: string[] = [];
	while (current.schemaVersion < CURRENT_SCHEMA_VERSION) {
		const step = MIGRATIONS.find((migration) => migration.from === current.schemaVersion);
		if (!step) {
			return {
				ok: false,
				code: "MIGRATION_GAP",
				message: `No migration from schemaVersion ${current.schemaVersion}`,
			};
		}
		current = step.migrate(current);
		applied.push(step.id);
		if (current.schemaVersion !== step.to) {
			return { ok: false, code: "MIGRATION_BAD_TARGET", message: step.id };
		}
	}
	return { ok: true, value: current, applied };
}
