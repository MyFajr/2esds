import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import {
	buildLibraryPackage,
	integrityHash,
	parseLibraryPackage,
	type EsdsLibraryPackage,
} from "./package-format";
import { migrateSnapshot } from "./migrations";

export interface BackupArtifact {
	readonly kind: "esds-backup";
	readonly createdAt: number;
	readonly package: EsdsLibraryPackage;
	readonly snapshot?: LibrarySnapshot;
	/** SHA-256 integrity for history fields stored beside (not inside) the package payload. */
	readonly historyIntegrity?: string;
}

type BackupHistory = Pick<LibrarySnapshot, "objectVersions" | "undoEntries" | "redoEntries">;

function getBackupHistory(snapshot: LibrarySnapshot): BackupHistory {
	return {
		...(snapshot.objectVersions !== undefined
			? { objectVersions: snapshot.objectVersions }
			: {}),
		...(snapshot.undoEntries !== undefined ? { undoEntries: snapshot.undoEntries } : {}),
		...(snapshot.redoEntries !== undefined ? { redoEntries: snapshot.redoEntries } : {}),
	};
}

function getBackupHistoryIntegrity(snapshot: LibrarySnapshot): string {
	return integrityHash(JSON.stringify(getBackupHistory(snapshot)) ?? "{}");
}

function stripBackupHistory(snapshot: LibrarySnapshot): LibrarySnapshot {
	const {
		objectVersions: _objectVersions,
		undoEntries: _undoEntries,
		redoEntries: _redoEntries,
		...rest
	} = snapshot;
	return rest;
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
		historyIntegrity: getBackupHistoryIntegrity(snapshot),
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
		historyIntegrity: getBackupHistoryIntegrity(snapshot),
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
		if (
			JSON.stringify(stripBackupHistory(migrated.value)) !==
			JSON.stringify(stripBackupHistory(migratedPackage.value))
		) {
			return {
				ok: false,
				code: "BACKUP_SNAPSHOT_MISMATCH",
				message: "Backup snapshot does not match its integrity-verified package",
			};
		}
	}

	// Older backup artifacts stored history only in the unhashed snapshot.
	// Keep those backups readable, but never restore unverified history state.
	let restorableSnapshot = stripBackupHistory(migrated.value);
	if (Object.prototype.hasOwnProperty.call(root, "historyIntegrity")) {
		if (
			typeof root.historyIntegrity !== "string" ||
			root.historyIntegrity !== getBackupHistoryIntegrity(sourceSnapshot)
		) {
			return {
				ok: false,
				code: "BACKUP_HISTORY_INTEGRITY",
				message:
					"Backup object-version or undo/redo history failed its SHA-256 integrity check",
			};
		}
		restorableSnapshot = {
			...restorableSnapshot,
			...getBackupHistory(migrated.value),
		};
	}
	const imported = library.importSnapshot(restorableSnapshot, mode);
	return {
		ok: imported.ok,
		code: imported.code,
		message: imported.message,
	};
}
