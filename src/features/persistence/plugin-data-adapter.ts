import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import { parseSnapshot, serializeSnapshot } from "./json-library-io";
import { migrateSnapshot } from "./migrations";

/** Minimal host surface — Obsidian Plugin exposes compatible methods. */
export interface PluginDataHost {
	loadData(): Promise<unknown>;
	saveData(data: unknown): Promise<void>;
}

export interface LoadLibraryResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly appliedMigrations: readonly string[];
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
		};
	}
	const text = typeof raw === "string" ? raw : JSON.stringify(raw);
	const parsed = parseSnapshot(text.includes("schemaVersion") ? text : JSON.stringify(raw));
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message, appliedMigrations: [] };
	}
	const migrated = migrateSnapshot(parsed.value);
	if (!migrated.ok) {
		return {
			ok: false,
			code: migrated.code,
			message: migrated.message,
			appliedMigrations: [],
		};
	}
	const imported = library.importSnapshot(migrated.value, "replace");
	if (!imported.ok) {
		return {
			ok: false,
			code: imported.code,
			message: imported.message,
			appliedMigrations: migrated.applied,
		};
	}
	return {
		ok: true,
		code: "LOADED",
		message: "Library loaded",
		appliedMigrations: migrated.applied,
	};
}

export async function saveLibraryToPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
): Promise<{ ok: boolean; code: string; message: string }> {
	const snapshot: LibrarySnapshot = library.exportSnapshot();
	const text = serializeSnapshot(snapshot);
	// Prefer structured object so Obsidian stores JSON object not double-encoded string.
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}
	await host.saveData(parsed.value);
	return { ok: true, code: "SAVED", message: "Library saved to plugin data" };
}
