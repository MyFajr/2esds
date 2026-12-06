import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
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
	readonly snapshot?: LibrarySnapshot;
}

export function createBackup(library: LibraryRepository): BackupArtifact {
	const snapshot = library.exportSnapshot();
	return {
		kind: "esds-backup",
		createdAt: Date.now(),
		package: buildLibraryPackage(snapshot.records, snapshot.recents, {
			...(snapshot.preferences ? { preferences: snapshot.preferences } : {}),
			...(snapshot.trashRecords ? { trashRecords: snapshot.trashRecords } : {}),
			...(snapshot.activityEvents
				? { activityEvents: snapshot.activityEvents }
				: {}),
		}),
		snapshot,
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

	let sourceSnapshot: LibrarySnapshot;
	if (root.snapshot && typeof root.snapshot === "object") {
		sourceSnapshot = root.snapshot as LibrarySnapshot;
	} else {
		const parsed = parseLibraryPackage(root.package);
		if (!parsed.ok) {
			return { ok: false, code: parsed.code, message: parsed.message };
		}
		sourceSnapshot = {
			schemaVersion: parsed.value.manifest.schemaVersion,
			records: parsed.value.records,
			recents: parsed.value.recents,
			...(parsed.value.preferences
				? { preferences: parsed.value.preferences }
				: {}),
			...(parsed.value.trashRecords
				? { trashRecords: parsed.value.trashRecords }
				: {}),
			...(parsed.value.activityEvents
				? { activityEvents: parsed.value.activityEvents }
				: {}),
		};
	}

	const migrated = migrateSnapshot(sourceSnapshot);
	if (!migrated.ok) {
		return { ok: false, code: migrated.code, message: migrated.message };
	}
	const imported = library.importSnapshot(migrated.value, mode);
	return {
		ok: imported.ok,
		code: imported.code,
		message: imported.message,
	};
}
