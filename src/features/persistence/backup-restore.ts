import type { LibraryRepository } from "./library-repository";
import {
	buildLibraryPackage,
	parseLibraryPackage,
	type EsdsLibraryPackage,
} from "./package-format";
import { migrateSnapshot } from "./migrations";

export interface BackupArtifact {
	readonly kind: "esds-backup";
	readonly createdAt: number;
	readonly package: EsdsLibraryPackage;
}

export function createBackup(library: LibraryRepository): BackupArtifact {
	const snapshot = library.exportSnapshot();
	return {
		kind: "esds-backup",
		createdAt: Date.now(),
		package: buildLibraryPackage(snapshot.records, snapshot.recents),
	};
}

export function restoreBackup(
	library: LibraryRepository,
	artifact: unknown,
	mode: "replace" | "merge" = "replace",
): { ok: boolean; code: string; message: string } {
	if (!artifact || typeof artifact !== "object") {
		return { ok: false, code: "SHAPE", message: "Invalid backup" };
	}
	const root = artifact as Record<string, unknown>;
	if (root.kind !== "esds-backup" || !root.package) {
		return { ok: false, code: "KIND", message: "Not an ESDS backup" };
	}
	const parsed = parseLibraryPackage(root.package);
	if (!parsed.ok) return { ok: false, code: parsed.code, message: parsed.message };
	const migrated = migrateSnapshot({
		schemaVersion: parsed.value.manifest.schemaVersion,
		records: parsed.value.records,
		recents: parsed.value.recents,
	});
	if (!migrated.ok) return { ok: false, code: migrated.code, message: migrated.message };
	const imported = library.importSnapshot(migrated.value, mode);
	return {
		ok: imported.ok,
		code: imported.code,
		message: imported.message,
	};
}
