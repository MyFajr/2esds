import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import { parseSnapshot, serializeSnapshot } from "./json-library-io";
import { migrateSnapshot } from "./migrations";
import type { BackupArtifact } from "./backup-restore";
import type { JournalEntry } from "./operation-journal";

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
	readonly journalEntries: readonly JournalEntry[];
}

export interface LoadLibraryResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly appliedMigrations: readonly string[];
	readonly lastBackup: BackupArtifact | null;
	readonly recoveryPoint: BackupArtifact | null;
	readonly journalEntries: readonly JournalEntry[];
}

const ENVELOPE_KEYS = new Set([
	"schemaVersion",
	"library",
	"lastBackup",
	"recoveryPoint",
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
	journalEntries: readonly JournalEntry[];
} {
	if (!raw || typeof raw === "string") {
		return { libraryRaw: raw, lastBackup: null, recoveryPoint: null, journalEntries: [] };
	}
	if (typeof raw === "object") {
		const root = raw as Record<string, unknown>;
		const journalEntries = Array.isArray(root.journalEntries)
			? (root.journalEntries as JournalEntry[])
			: [];
		if (root.library && typeof root.library === "object") {
			return {
				libraryRaw: root.library,
				lastBackup: isBackupArtifact(root.lastBackup) ? root.lastBackup : null,
				recoveryPoint: isBackupArtifact(root.recoveryPoint) ? root.recoveryPoint : null,
				journalEntries,
			};
		}
		if ("schemaVersion" in root && "records" in root) {
			return { libraryRaw: root, lastBackup: null, recoveryPoint: null, journalEntries };
		}
	}
	return { libraryRaw: raw, lastBackup: null, recoveryPoint: null, journalEntries: [] };
}

/**
 * Load snapshot from plugin data, migrate, import into repository (replace).
 * Does not touch user notes or vault files outside plugin data.
 */
export async function loadLibraryFromPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
): Promise<LoadLibraryResult> {
	const raw = await host.loadData();
	if (raw === null || raw === undefined || raw === "") {
		return {
			ok: true,
			code: "EMPTY",
			message: "No stored library; starting empty",
			appliedMigrations: [],
			lastBackup: null,
			recoveryPoint: null,
			journalEntries: [],
		};
	}
	const { libraryRaw, lastBackup, recoveryPoint, journalEntries } = extractEnvelope(raw);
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
		journalEntries,
	};
}

export async function saveLibraryToPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
	lastBackup: BackupArtifact | null = null,
	journalEntries: readonly JournalEntry[] = [],
	recoveryPoint: BackupArtifact | null = null,
): Promise<{ ok: boolean; code: string; message: string }> {
	const snapshot: LibrarySnapshot = library.exportSnapshot();
	const text = serializeSnapshot(snapshot);
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}

	let preservedFields: Record<string, unknown> = {};
	try {
		const existing = await host.loadData();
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
	return { ok: true, code: "SAVED", message: "Library saved to plugin data" };
}
