import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import { parseSnapshot, serializeSnapshot } from "./json-library-io";
import { migrateSnapshot } from "./migrations";
import type { BackupArtifact } from "./backup-restore";

/** Minimal host surface — Obsidian Plugin exposes compatible methods. */
export interface PluginDataHost {
	loadData(): Promise<unknown>;
	saveData(data: unknown): Promise<void>;
}

export interface PluginDataEnvelope {
	readonly schemaVersion: number;
	readonly library: LibrarySnapshot;
	readonly lastBackup: BackupArtifact | null;
}

export interface LoadLibraryResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly appliedMigrations: readonly string[];
	readonly lastBackup: BackupArtifact | null;
}

function isBackupArtifact(value: unknown): value is BackupArtifact {
	if (!value || typeof value !== "object") return false;
	const root = value as Record<string, unknown>;
	return root.kind === "esds-backup" && root.package !== undefined;
}

function extractEnvelope(raw: unknown): {
	libraryRaw: unknown;
	lastBackup: BackupArtifact | null;
} {
	if (!raw || typeof raw === "string") {
		return { libraryRaw: raw, lastBackup: null };
	}
	if (typeof raw === "object") {
		const root = raw as Record<string, unknown>;
		if (root.library && typeof root.library === "object") {
			return {
				libraryRaw: root.library,
				lastBackup: isBackupArtifact(root.lastBackup) ? root.lastBackup : null,
			};
		}
		// Legacy: snapshot stored at root
		if ("schemaVersion" in root && "records" in root) {
			return { libraryRaw: root, lastBackup: null };
		}
	}
	return { libraryRaw: raw, lastBackup: null };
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
		};
	}
	const { libraryRaw, lastBackup } = extractEnvelope(raw);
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
		};
	}
	return {
		ok: true,
		code: "LOADED",
		message: "Library loaded",
		appliedMigrations: migrated.applied,
		lastBackup,
	};
}

export async function saveLibraryToPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
	lastBackup: BackupArtifact | null = null,
): Promise<{ ok: boolean; code: string; message: string }> {
	const snapshot: LibrarySnapshot = library.exportSnapshot();
	const text = serializeSnapshot(snapshot);
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}
	const envelope: PluginDataEnvelope = {
		schemaVersion: 1,
		library: parsed.value,
		lastBackup,
	};
	await host.saveData(envelope);
	return { ok: true, code: "SAVED", message: "Library saved to plugin data" };
}
