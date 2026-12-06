import type { BackupArtifact } from "./backup-restore";
import { restoreBackup } from "./backup-restore";
import type { LibraryRepository } from "./library-repository";
import type { ImportOperationIntent, OperationJournal } from "./operation-journal";

export type InterruptedImportRecoveryResult =
	| { readonly status: "not-needed" }
	| {
			readonly status: "recovered";
			readonly operationId: string;
			readonly operation: string;
			readonly code: string;
			readonly message: string;
			readonly importIntent: ImportOperationIntent | null;
	  }
	| {
			readonly status: "blocked";
			readonly code: string;
			readonly message: string;
	  };

/**
 * Roll back an import or backup restore whose durable journal still says "started".
 *
 * Mutations may be persisted incrementally, so startup restores the durable
 * pre-operation recovery point. Imports can then be explicitly resumed from
 * their stored intent; backup restores are left rolled back.
 */
export function recoverInterruptedImport(
	library: LibraryRepository,
	journal: OperationJournal,
	recoveryPoint: BackupArtifact | null,
): InterruptedImportRecoveryResult {
	const pending = journal
		.incomplete()
		.filter(
			(entry) =>
				entry.operation === "package.import" ||
				entry.operation === "package.import.resume" ||
				entry.operation === "backup.restore",
		);
	if (pending.length === 0) return { status: "not-needed" };
	if (pending.length !== 1) {
		return {
			status: "blocked",
			code: "MULTIPLE_INTERRUPTED_IMPORTS",
			message:
				"More than one persistence operation is marked as interrupted; automatic rollback is ambiguous",
		};
	}
	const [entry] = pending;
	if (!entry || !recoveryPoint) {
		return {
			status: "blocked",
			code: "RECOVERY_POINT_MISSING",
			message:
				"An interrupted persistence operation has no durable pre-operation recovery point",
		};
	}

	const restored = restoreBackup(library, recoveryPoint, "replace");
	if (!restored.ok) {
		return {
			status: "blocked",
			code: restored.code,
			message:
				entry.operation === "backup.restore"
					? `Interrupted backup restore could not be rolled back: ${restored.message}`
					: `Interrupted import could not be rolled back: ${restored.message}`,
		};
	}

	journal.complete(
		entry.id,
		"rolled_back",
		entry.operation === "backup.restore"
			? "Recovered after restart; the durable pre-restore snapshot was restored"
			: "Recovered after restart; the durable pre-import snapshot was restored",
	);
	return {
		status: "recovered",
		operationId: entry.id,
		operation: entry.operation,
		code: entry.operation === "backup.restore" ? "RESTORE_ROLLED_BACK" : "IMPORT_ROLLED_BACK",
		message:
			entry.operation === "backup.restore"
				? "Interrupted backup restore was rolled back to its pre-restore snapshot"
				: "Interrupted import was rolled back to its pre-import snapshot",
		importIntent: entry.importIntent ?? null,
	};
}
