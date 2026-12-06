import { describe, expect, it } from "vitest";
import { migrateSnapshot } from "../../../src/features/persistence/migrations";
import {
	defaultLibraryPreferences,
	type LibraryRecord,
} from "../../../src/features/persistence/types";
import { libraryRecordContentHash } from "../../../src/features/persistence/package-format";

describe("migrateSnapshot", () => {
	it("migrates v0 snapshot to current schema", () => {
		const result = migrateSnapshot({
			schemaVersion: 0,
			records: [
				{
					id: "pal-1",
					kind: "palette",
					name: "Old",
					notes: "",
					categoryId: null,
					schemaVersion: 0,
					revision: 1,
					createdAt: 1,
					updatedAt: 1,
					favorite: undefined as unknown as boolean,
					trashedAt: undefined as unknown as null,
					roleColors: {},
					tags: [],
				},
			],
			recents: [],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.schemaVersion).toBe(2);
		expect(result.applied.length).toBeGreaterThan(0);
		expect(result.value.records[0]?.favorite).toBe(false);
		const migratedRecord = result.value.records[0];
		expect(migratedRecord).toBeDefined();
		if (migratedRecord) {
			expect(migratedRecord.contentHash).toBe(libraryRecordContentHash(migratedRecord));
		}
	});

	it("migrates a v1 snapshot to the current schema and derives trash records", () => {
		const result = migrateSnapshot({
			schemaVersion: 1,
			records: [
				{
					id: "pal-1",
					kind: "palette",
					name: "V1 palette",
					notes: "",
					categoryId: null,
					schemaVersion: 1,
					revision: 1,
					createdAt: 1,
					updatedAt: 1,
					favorite: true,
					trashedAt: 42,
					roleColors: {},
					tags: [],
				},
				{
					id: "pal-2",
					kind: "palette",
					name: "V1 kept",
					notes: "",
					categoryId: null,
					schemaVersion: 1,
					revision: 2,
					createdAt: 1,
					updatedAt: 1,
					favorite: false,
					trashedAt: null,
					roleColors: {},
					tags: [],
				},
			],
			recents: [],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.schemaVersion).toBe(2);
		expect(result.value.records[0]?.lastUsedAt).toBeNull();
		expect(result.value.records[1]?.itemOrder).toBe(1);
		const migrated = result.value.records[1];
		expect(migrated).toBeDefined();
		if (migrated) {
			expect(migrated.contentHash).toBe(libraryRecordContentHash(migrated));
		}
		expect(result.value.preferences).toEqual(defaultLibraryPreferences());
		expect(result.value.activityEvents).toEqual([]);
		const trashRecords = result.value.trashRecords ?? [];
		expect(trashRecords).toHaveLength(1);
		const trashRecord = trashRecords[0];
		expect(trashRecord).toBeDefined();
		if (trashRecord) {
			expect(trashRecord.recordKind).toBe("palette");
			expect(trashRecord.recordId).toBe("pal-1");
			expect(trashRecord.operationId).toBe("migration-v1");
		}
	});

	it("preserves unknown optional fields through migration", () => {
		const recordWithUnknownField = {
			id: "pal-1",
			kind: "palette",
			name: "With unknown field",
			notes: "",
			categoryId: null,
			schemaVersion: 1,
			revision: 1,
			createdAt: 1,
			updatedAt: 1,
			favorite: false,
			trashedAt: null,
			roleColors: {},
			tags: [],
			customFutureField: "keep-me",
		};
		const result = migrateSnapshot({
			schemaVersion: 1,
			records: [recordWithUnknownField as unknown as LibraryRecord],
			recents: [],
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const migrated = result.value.records[0];
		expect(migrated).toBeDefined();
		if (migrated) {
			expect((migrated as unknown as Record<string, unknown>).customFutureField).toBe(
				"keep-me",
			);
		}
	});

	it("rejects future schema", () => {
		const result = migrateSnapshot({ schemaVersion: 99, records: [], recents: [] });
		expect(result.ok).toBe(false);
	});
});
