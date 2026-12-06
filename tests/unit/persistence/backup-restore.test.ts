import { describe, expect, it } from "vitest";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";
import type { PaletteColorRole, PaletteV2 } from "../../../src/core/palette/types";
import type { SemanticClassId } from "../../../src/core/semantic-classes/ids";
import { createBackup, restoreBackup } from "../../../src/features/persistence/backup-restore";

function validPalettePayload(id: string, name: string): PaletteV2 {
	const semanticRoles = {} as Record<SemanticClassId, PaletteColorRole>;
	for (const semanticId of semanticClassIds) {
		semanticRoles[semanticId] = { color: "#ffffff" };
	}
	return { schemaVersion: "2.0", type: "esds-palette", id, name, paletteVersion: "1.0", semanticRoles };
}
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";

describe("backup/restore", () => {
	it("round-trips library via backup artifact", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1", payload: validPalettePayload("payload", "P1") });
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
		expect(restored?.kind === "palette" ? restored.payload : null).toEqual(validPalettePayload("payload", "P1"));
	});
});
