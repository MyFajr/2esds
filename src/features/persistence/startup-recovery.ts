import type { BackupArtifact } from "./backup-restore";
import { restoreBackup } from "./backup-restore";
import type { LibraryRepository } from "./library-repository";
import type { ImportOperationIntent, OperationJournal } from "./operation-journal";

export type InterruptedImportRecoveryResult =
	| { readonly status: "not-needed" }
	| {
			readonly status: "recovered";
			readonly operationId: string;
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
 * Roll back an import whose durable journal still says "started".
 *
 * Import commits are persisted incrementally, so the only safe automatic
 * recovery is restoring the pre-import recovery point. The operation is not
 * replayed: the user may review and retry it after the library is consistent.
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
				entry.operation === "package.import" || entry.operation === "package.import.resume",
		);
	if (pending.length === 0) return { status: "not-needed" };
	if (pending.length !== 1) {
		return {
			status: "blocked",
			code: "MULTIPLE_INTERRUPTED_IMPORTS",
			message:
				"More than one import is marked as interrupted; automatic rollback is ambiguous",
		};
	}
	const [entry] = pending;
	if (!entry || !recoveryPoint) {
		return {
			status: "blocked",
			code: "RECOVERY_POINT_MISSING",
			message: "An interrupted import has no durable pre-import recovery point",
		};
	}

	const restored = restoreBackup(library, recoveryPoint, "replace");
	if (!restored.ok) {
		return {
			status: "blocked",
			code: restored.code,
			message: `Interrupted import could not be rolled back: ${restored.message}`,
		};
	}

	journal.complete(
		entry.id,
		"rolled_back",
		"Recovered after restart; the durable pre-import snapshot was restored",
	);
	return {
		status: "recovered",
		operationId: entry.id,
		code: "IMPORT_ROLLED_BACK",
		message: "Interrupted import was rolled back to its pre-import snapshot",
		importIntent: entry.importIntent ?? null,
	};
}
