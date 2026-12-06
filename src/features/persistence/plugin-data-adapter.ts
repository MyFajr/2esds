import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import { parseSnapshot, serializeSnapshot } from "./json-library-io";
import { migrateSnapshot } from "./migrations";
import type { BackupArtifact } from "./backup-restore";
import { isJournalEntry, type JournalEntry } from "./operation-journal";

/** Minimal host surface — Obsidian Plugin exposes compatible methods. */
export interface PluginDataHost {
	loadData(): Promise<unknown>;
	saveData(data: unknown): Promise<void>;
}

export interface PluginDataEnvelope {
	readonly [key: string]: unknown;
	readonly schemaVersion: number;
	readonly library: LibrarySnapshot;
	readonly lastBackup: BackupArtifact | null;
	readonly recoveryPoint: BackupArtifact | null;
	readonly migrationBackup: BackupArtifact | null;
	readonly journalEntries: readonly JournalEntry[];
}

export interface LoadLibraryResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly appliedMigrations: readonly string[];
	readonly lastBackup: BackupArtifact | null;
	readonly recoveryPoint: BackupArtifact | null;
	readonly migrationBackup: BackupArtifact | null;
	readonly journalEntries: readonly JournalEntry[];
	readonly preMigrationSnapshot?: LibrarySnapshot;
}

const ENVELOPE_KEYS = new Set([
	"schemaVersion",
	"library",
	"lastBackup",
	"recoveryPoint",
	"migrationBackup",
	"journalEntries",
	"records",
	"recents",
]);

function isBackupArtifact(value: unknown): value is BackupArtifact {
	if (!value || typeof value !== "object") return false;
	const root = value as Record<string, unknown>;
	return root.kind === "esds-backup" && root.package !== undefined;
}

function extractEnvelope(raw: unknown): {
	libraryRaw: unknown;
	lastBackup: BackupArtifact | null;
	recoveryPoint: BackupArtifact | null;
	migrationBackup: BackupArtifact | null;
	journalEntries: readonly JournalEntry[];
	journalInvalid: boolean;
} {
	if (!raw || typeof raw === "string") {
		return { libraryRaw: raw, lastBackup: null, recoveryPoint: null, migrationBackup: null, journalEntries: [], journalInvalid: false };
	}
	if (typeof raw === "object") {
		const root = raw as Record<string, unknown>;
		const hasJournalEntries = Object.prototype.hasOwnProperty.call(root, "journalEntries");
		const journalInvalid = hasJournalEntries && (
			!Array.isArray(root.journalEntries) ||
			!root.journalEntries.every(isJournalEntry)
		);
		const journalEntries = Array.isArray(root.journalEntries)
			? root.journalEntries.filter(isJournalEntry)
			: [];
		if (root.library && typeof root.library === "object") {
			return {
				libraryRaw: root.library,
				lastBackup: isBackupArtifact(root.lastBackup) ? root.lastBackup : null,
				recoveryPoint: isBackupArtifact(root.recoveryPoint) ? root.recoveryPoint : null,
				migrationBackup: isBackupArtifact(root.migrationBackup) ? root.migrationBackup : null,
				journalEntries,
				journalInvalid,
			};
		}
		if ("schemaVersion" in root && "records" in root) {
			return { libraryRaw: root, lastBackup: null, recoveryPoint: null, migrationBackup: null, journalEntries, journalInvalid };
		}
	}
	return { libraryRaw: raw, lastBackup: null, recoveryPoint: null, migrationBackup: null, journalEntries: [], journalInvalid: false };
}

/**
 * Load snapshot from plugin data, migrate, import into repository (replace).
 * Does not touch user notes or vault files outside plugin data.
 */
export async function loadLibraryFromPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
): Promise<LoadLibraryResult> {
	let raw: unknown;
	try {
		raw = await host.loadData();
	} catch (error) {
		return {
			ok: false,
			code: "LOAD_FAILED",
			message: error instanceof Error ? error.message : "Plugin data could not be read",
			appliedMigrations: [],
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
	}
	if (raw === null || raw === undefined || raw === "") {
		return {
			ok: true,
			code: "EMPTY",
			message: "No stored library; starting empty",
			appliedMigrations: [],
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
	}
	const { libraryRaw, lastBackup, recoveryPoint, migrationBackup, journalEntries, journalInvalid } = extractEnvelope(raw);
	if (journalInvalid) {
		return {
			ok: false,
			code: "JOURNAL_SHAPE",
			message: "Stored operation journal is malformed; Stage 7 actions are disabled to protect recovery state",
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries: [],
		};
	}
	const text = typeof libraryRaw === "string" ? libraryRaw : JSON.stringify(libraryRaw);
	const parsed = parseSnapshot(
		text.includes("schemaVersion") ? text : JSON.stringify(libraryRaw),
	);
	if (!parsed.ok) {
		return {
			ok: false,
			code: parsed.code,
			message: parsed.message,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries,
		};
	}
	const migrated = migrateSnapshot(parsed.value);
	if (!migrated.ok) {
		return {
			ok: false,
			code: migrated.code,
			message: migrated.message,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			journalEntries,
		};
	}
	const imported = library.importSnapshot(migrated.value, "replace");
	if (!imported.ok) {
		return {
			ok: false,
			code: imported.code,
			message: imported.message,
			appliedMigrations: migrated.applied,
			lastBackup,
			recoveryPoint,
			journalEntries,
		};
	}
	return {
		ok: true,
		code: "LOADED",
		message: "Library loaded",
		appliedMigrations: migrated.applied,
		lastBackup,
		recoveryPoint,
		migrationBackup,
		journalEntries,
		...(migrated.applied.length > 0 ? { preMigrationSnapshot: parsed.value } : {}),
	};
}

export async function saveLibraryToPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
	lastBackup: BackupArtifact | null = null,
	journalEntries: readonly JournalEntry[] = [],
	recoveryPoint: BackupArtifact | null = null,
	migrationBackup: BackupArtifact | null = null,
	snapshotOverride?: LibrarySnapshot,
): Promise<{ ok: boolean; code: string; message: string }> {
	if (!journalEntries.every(isJournalEntry)) {
		return { ok: false, code: "JOURNAL_SHAPE", message: "Refusing to persist malformed operation journal entries" };
	}
	const snapshot: LibrarySnapshot = snapshotOverride ?? library.exportSnapshot();
	const text = serializeSnapshot(snapshot);
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}

	let preservedFields: Record<string, unknown> = {};
	try {
		const existing = await host.loadData();
		const existingEnvelope = extractEnvelope(existing);
		if (existingEnvelope.journalInvalid) {
			return { ok: false, code: "JOURNAL_SHAPE", message: "Existing operation journal is malformed; refusing to overwrite it" };
		}
		if (existing && typeof existing === "object" && !Array.isArray(existing)) {
			preservedFields = Object.fromEntries(
				Object.entries(existing as Record<string, unknown>).filter(
					([key]) => !ENVELOPE_KEYS.has(key),
				),
			);
		}
	} catch (error) {
		return {
			ok: false,
			code: "LOAD_FAILED",
			message: error instanceof Error ? error.message : "Plugin data could not be read",
		};
	}

	const envelope: PluginDataEnvelope = {
		...preservedFields,
		schemaVersion: 1,
		library: parsed.value,
		lastBackup,
		recoveryPoint,
		migrationBackup,
		journalEntries: [...journalEntries].slice(0, 50),
	};
	try {
		await host.saveData(envelope);
	} catch (error) {
		return {
			ok: false,
			code: "SAVE_FAILED",
			message: error instanceof Error ? error.message : "Plugin data save failed",
		};
	}

	let readbackRaw: unknown;
	try {
		readbackRaw = await host.loadData();
	} catch (error) {
		return {
			ok: false,
			code: "OUTCOME_UNKNOWN",
			message: error instanceof Error
				? `Save completed but readback failed: ${error.message}`
				: "Save completed but readback failed",
		};
	}
	const readback = extractEnvelope(readbackRaw);
	const readbackText = typeof readback.libraryRaw === "string"
		? readback.libraryRaw
		: JSON.stringify(readback.libraryRaw) ?? "";
	const readbackParsed = readback.journalInvalid ? null : parseSnapshot(readbackText);
	if (
		!readbackParsed?.ok ||
		serializeSnapshot(readbackParsed.value) !== text ||
		JSON.stringify(readback.lastBackup) !== JSON.stringify(lastBackup) ||
		JSON.stringify(readback.recoveryPoint) !== JSON.stringify(recoveryPoint) ||
		JSON.stringify(readback.migrationBackup) !== JSON.stringify(migrationBackup) ||
		JSON.stringify(readback.journalEntries) !== JSON.stringify(envelope.journalEntries)
	) {
		return {
			ok: false,
			code: "OUTCOME_UNKNOWN",
			message: "Save returned, but persisted data did not pass readback verification",
		};
	}
	return { ok: true, code: "SAVED", message: "Library saved and verified by readback" };
}
