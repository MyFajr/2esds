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
			...(snapshot.activityEvents ? { activityEvents: snapshot.activityEvents } : {}),
		}),
		snapshot,
	};
}

/** Create a verified recovery artifact while retaining the exact pre-migration snapshot. */
export function createBackupFromSnapshot(snapshot: LibrarySnapshot): BackupArtifact | null {
	const migrated = migrateSnapshot(snapshot);
	if (!migrated.ok) return null;
	const current = migrated.value;
	return {
		kind: "esds-backup",
		createdAt: Date.now(),
		package: buildLibraryPackage(current.records, current.recents, {
			...(current.preferences ? { preferences: current.preferences } : {}),
			...(current.trashRecords ? { trashRecords: current.trashRecords } : {}),
			...(current.activityEvents ? { activityEvents: current.activityEvents } : {}),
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

	const parsed = parseLibraryPackage(root.package);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}
	const packageSnapshot: LibrarySnapshot = {
		schemaVersion: parsed.value.manifest.schemaVersion,
		records: parsed.value.records,
		recents: parsed.value.recents,
		...(parsed.value.preferences ? { preferences: parsed.value.preferences } : {}),
		...(parsed.value.trashRecords ? { trashRecords: parsed.value.trashRecords } : {}),
		...(parsed.value.activityEvents ? { activityEvents: parsed.value.activityEvents } : {}),
	};
	const sourceSnapshot =
		root.snapshot && typeof root.snapshot === "object"
			? (root.snapshot as LibrarySnapshot)
			: packageSnapshot;

	const migrated = migrateSnapshot(sourceSnapshot);
	if (!migrated.ok) {
		return { ok: false, code: migrated.code, message: migrated.message };
	}
	const migratedPackage = migrateSnapshot(packageSnapshot);
	if (!migratedPackage.ok) {
		return {
			ok: false,
			code: migratedPackage.code,
			message: migratedPackage.message,
		};
	}
	if (root.snapshot) {
		const stripHistory = (snapshot: LibrarySnapshot): LibrarySnapshot => {
			const {
				objectVersions: _objectVersions,
				undoEntries: _undoEntries,
				redoEntries: _redoEntries,
				...rest
			} = snapshot;
			return rest;
		};
		if (
			JSON.stringify(stripHistory(migrated.value)) !==
			JSON.stringify(stripHistory(migratedPackage.value))
		) {
			return {
				ok: false,
				code: "BACKUP_SNAPSHOT_MISMATCH",
				message: "Backup snapshot does not match its integrity-verified package",
			};
		}
	}
	const imported = library.importSnapshot(migrated.value, mode);
	return {
		ok: imported.ok,
		code: imported.code,
		message: imported.message,
	};
}
