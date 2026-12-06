import { describe, expect, it } from "vitest";
import { createBackup, restoreBackup } from "../../../src/features/persistence/backup-restore";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";

describe("backup/restore", () => {
	it("round-trips library via backup artifact", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1", payload: { schemaVersion: 2, id: "payload", name: "P1", roles: {} } as never });
		repo.setFavorite("palette", repo.list("palette")[0]!.id, true, 1);
		repo.recordRecent({
			recordId: repo.list("palette")[0]!.id,
			kind: "palette",
			eventType: "apply",
		});
		const backup = createBackup(repo);
		const other = new MemoryLibraryRepository();
		const result = restoreBackup(other, backup, "replace");
		expect(result.ok).toBe(true);
		expect(other.list("palette")[0]?.name).toBe("P1");
		expect(other.list("palette")[0]?.favorite).toBe(true);
		expect(other.listRecents("palette").length).toBe(1);
		const restored = other.list("palette")[0];
		expect(restored?.kind === "palette" ? restored.payload : null).toEqual({ schemaVersion: 2, id: "payload", name: "P1", roles: {} });
	});
});
