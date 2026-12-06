import { describe, expect, it } from "vitest";
import { migrateSnapshot } from "../../../src/features/persistence/migrations";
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
			expect(migratedRecord.contentHash).toBe(
				libraryRecordContentHash(migratedRecord),
			);
		}
	});

	it("rejects future schema", () => {
		const result = migrateSnapshot({ schemaVersion: 99, records: [], recents: [] });
		expect(result.ok).toBe(false);
	});
});
