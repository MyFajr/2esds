import type { LibraryRepository, LibrarySnapshot } from "./library-repository";
import { parseSnapshot, serializeSnapshot } from "./json-library-io";
import { migrateSnapshot } from "./migrations";
import type { BackupArtifact } from "./backup-restore";
import { integrityHash } from "./package-format";
import { isJournalEntry, type JournalEntry } from "./operation-journal";
import {
	NOTE_ASSIGNMENTS_KEY,
	normalizeNoteAssignments,
	type NoteAssignmentsData,
} from "../styling/note-assignments";

/** Minimal host surface — Obsidian Plugin exposes compatible methods. */
export interface PluginDataHost {
	loadData(): Promise<unknown>;
	saveData(data: unknown): Promise<void>;
}

export interface PluginDataEnvelope {
	readonly [key: string]: unknown;
	readonly schemaVersion: number;
	readonly generation: number;
	readonly generationHash: string;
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
	readonly generation: number;
	readonly appliedMigrations: readonly string[];
	readonly lastBackup: BackupArtifact | null;
	readonly recoveryPoint: BackupArtifact | null;
	readonly migrationBackup: BackupArtifact | null;
	readonly journalEntries: readonly JournalEntry[];
	readonly preMigrationSnapshot?: LibrarySnapshot;
}

type SaveLibraryResult = {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly generation?: number;
};

const ENVELOPE_SCHEMA_VERSION = 2;

const ENVELOPE_KEYS = new Set([
	"schemaVersion",
	"generation",
	"generationHash",
	"library",
	"lastBackup",
	"recoveryPoint",
	"migrationBackup",
	"journalEntries",
	"records",
	"recents",
	"preferences",
	"trashRecords",
	"activityEvents",
]);

const hostWriteQueues = new WeakMap<PluginDataHost, Promise<SaveLibraryResult>>();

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
	generation: number;
	generationHash: string | null;
	generationInvalid: boolean;
	envelopeInvalid: boolean;
	backupInvalid: boolean;
} {
	if (!raw || typeof raw === "string") {
		return {
			libraryRaw: raw,
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
			journalInvalid: false,
			generation: 0,
			generationHash: null,
			generationInvalid: false,
			envelopeInvalid: false,
			backupInvalid: false,
		};
	}
	if (typeof raw === "object") {
		const root = raw as Record<string, unknown>;
		const hasGeneration =
			Object.prototype.hasOwnProperty.call(root, "generation") ||
			Object.prototype.hasOwnProperty.call(root, "generationHash");
		const generation = typeof root.generation === "number" ? root.generation : 0;
		const generationHash = typeof root.generationHash === "string" ? root.generationHash : null;
		let generationInvalid = false;
		if (hasGeneration) {
			if (!Number.isInteger(root.generation) || generation < 0 || generationHash === null) {
				generationInvalid = true;
			} else {
				const { generationHash: _storedHash, ...generationBody } = root;
				generationInvalid =
					integrityHash(JSON.stringify(generationBody)) !== generationHash;
			}
		}

		const hasLibraryEnvelope = Boolean(root.library && typeof root.library === "object");
		const envelopeInvalid =
			hasLibraryEnvelope &&
			Object.prototype.hasOwnProperty.call(root, "schemaVersion") &&
			(typeof root.schemaVersion !== "number" ||
				!Number.isInteger(root.schemaVersion) ||
				root.schemaVersion < 1 ||
				root.schemaVersion > ENVELOPE_SCHEMA_VERSION);
		const backupInvalid = ["lastBackup", "recoveryPoint", "migrationBackup"].some(
			(key) =>
				Object.prototype.hasOwnProperty.call(root, key) &&
				root[key] !== null &&
				root[key] !== undefined &&
				!isBackupArtifact(root[key]),
		);
		const hasJournalEntries = Object.prototype.hasOwnProperty.call(root, "journalEntries");
		const journalInvalid =
			hasJournalEntries &&
			(!Array.isArray(root.journalEntries) || !root.journalEntries.every(isJournalEntry));
		const journalEntries = Array.isArray(root.journalEntries)
			? root.journalEntries.filter(isJournalEntry)
			: [];

		if (root.library && typeof root.library === "object") {
			return {
				libraryRaw: root.library,
				lastBackup: isBackupArtifact(root.lastBackup) ? root.lastBackup : null,
				recoveryPoint: isBackupArtifact(root.recoveryPoint) ? root.recoveryPoint : null,
				migrationBackup: isBackupArtifact(root.migrationBackup)
					? root.migrationBackup
					: null,
				journalEntries,
				journalInvalid,
				generation,
				generationHash,
				generationInvalid,
				envelopeInvalid,
				backupInvalid,
			};
		}
		if ("schemaVersion" in root && "records" in root) {
			return {
				libraryRaw: root,
				lastBackup: null,
				recoveryPoint: null,
				migrationBackup: null,
				journalEntries,
				journalInvalid,
				generation,
				generationHash,
				generationInvalid,
				envelopeInvalid,
				backupInvalid,
			};
		}
	}
	return {
		libraryRaw: raw,
		lastBackup: null,
		recoveryPoint: null,
		migrationBackup: null,
		journalEntries: [],
		journalInvalid: false,
		generation: 0,
		generationHash: null,
		generationInvalid: false,
		envelopeInvalid: false,
		backupInvalid: false,
	};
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
			generation: 0,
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
			generation: 0,
			appliedMigrations: [],
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
	}

	const {
		libraryRaw,
		lastBackup,
		recoveryPoint,
		migrationBackup,
		journalEntries,
		journalInvalid,
		generation,
		generationInvalid,
		envelopeInvalid,
		backupInvalid,
	} = extractEnvelope(raw);
	if (backupInvalid) {
		return {
			ok: false,
			code: "BACKUP_SHAPE",
			message: "Stored backup metadata is malformed; refusing to discard or overwrite it",
			generation,
			appliedMigrations: [],
			lastBackup: null,
			recoveryPoint: null,
			migrationBackup: null,
			journalEntries: [],
		};
	}
	if (envelopeInvalid) {
		return {
			ok: false,
			code: "ENVELOPE_VERSION",
			message:
				"Stored plugin-data envelope version is not supported; refusing to overwrite it",
			generation,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries: [],
		};
	}
	if (generationInvalid) {
		return {
			ok: false,
			code: "GENERATION_INVALID",
			message:
				"Stored generation metadata failed integrity validation; refusing to load or overwrite it",
			generation,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries: [],
		};
	}
	if (journalInvalid) {
		return {
			ok: false,
			code: "JOURNAL_SHAPE",
			message:
				"Stored operation journal is malformed; Stage 7 actions are disabled to protect recovery state",
			generation,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries: [],
		};
	}

	const text = typeof libraryRaw === "string" ? libraryRaw : (JSON.stringify(libraryRaw) ?? "");
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return {
			ok: false,
			code: parsed.code,
			message: parsed.message,
			generation,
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
			generation,
			appliedMigrations: [],
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries,
		};
	}
	const imported = library.importSnapshot(migrated.value, "replace");
	if (!imported.ok) {
		return {
			ok: false,
			code: imported.code,
			message: imported.message,
			generation,
			appliedMigrations: migrated.applied,
			lastBackup,
			recoveryPoint,
			migrationBackup,
			journalEntries,
		};
	}
	return {
		ok: true,
		code: "LOADED",
		message: "Library loaded",
		generation,
		appliedMigrations: migrated.applied,
		lastBackup,
		recoveryPoint,
		migrationBackup,
		journalEntries,
		...(migrated.applied.length > 0 ? { preMigrationSnapshot: parsed.value } : {}),
	};
}

/**
 * Serialize writes per host and compare the caller's known generation before
 * replacing the stored snapshot. This prevents stale in-process sessions from
 * overwriting newer data and verifies the committed generation by readback.
 */
export function saveLibraryToPluginData(
	host: PluginDataHost,
	library: LibraryRepository,
	lastBackup: BackupArtifact | null = null,
	journalEntries: readonly JournalEntry[] = [],
	recoveryPoint: BackupArtifact | null = null,
	migrationBackup: BackupArtifact | null = null,
	snapshotOverride?: LibrarySnapshot,
	expectedGeneration?: number,
): Promise<SaveLibraryResult> {
	const previous = hostWriteQueues.get(host);
	const operation = previous
		? previous.then(
				() =>
					saveLibraryToPluginDataUnlocked(
						host,
						library,
						lastBackup,
						journalEntries,
						recoveryPoint,
						migrationBackup,
						snapshotOverride,
						expectedGeneration,
					),
				() =>
					saveLibraryToPluginDataUnlocked(
						host,
						library,
						lastBackup,
						journalEntries,
						recoveryPoint,
						migrationBackup,
						snapshotOverride,
						expectedGeneration,
					),
			)
		: saveLibraryToPluginDataUnlocked(
				host,
				library,
				lastBackup,
				journalEntries,
				recoveryPoint,
				migrationBackup,
				snapshotOverride,
				expectedGeneration,
			);
	const pending = operation.catch((error: unknown) => ({
		ok: false,
		code: "SAVE_FAILED",
		message: error instanceof Error ? error.message : "Plugin data save failed",
	}));
	hostWriteQueues.set(host, pending);
	return pending.finally(() => {
		if (hostWriteQueues.get(host) === pending) hostWriteQueues.delete(host);
	});
}

async function saveLibraryToPluginDataUnlocked(
	host: PluginDataHost,
	library: LibraryRepository,
	lastBackup: BackupArtifact | null,
	journalEntries: readonly JournalEntry[],
	recoveryPoint: BackupArtifact | null,
	migrationBackup: BackupArtifact | null,
	snapshotOverride: LibrarySnapshot | undefined,
	expectedGeneration: number | undefined,
): Promise<SaveLibraryResult> {
	if (
		[lastBackup, recoveryPoint, migrationBackup].some(
			(artifact) => artifact !== null && !isBackupArtifact(artifact),
		)
	) {
		return {
			ok: false,
			code: "BACKUP_SHAPE",
			message: "Refusing to persist malformed backup metadata",
		};
	}
	if (!journalEntries.every(isJournalEntry)) {
		return {
			ok: false,
			code: "JOURNAL_SHAPE",
			message: "Refusing to persist malformed operation journal entries",
		};
	}
	const snapshot: LibrarySnapshot = snapshotOverride ?? library.exportSnapshot();
	const text = serializeSnapshot(snapshot);
	const parsed = parseSnapshot(text);
	if (!parsed.ok) {
		return { ok: false, code: parsed.code, message: parsed.message };
	}

	let preservedFields: Record<string, unknown> = {};
	let currentGeneration = 0;
	try {
		const existing = await host.loadData();
		const existingEnvelope = extractEnvelope(existing);
		if (existingEnvelope.backupInvalid) {
			return {
				ok: false,
				code: "BACKUP_SHAPE",
				message: "Existing backup metadata is malformed; refusing to overwrite it",
			};
		}
		if (existingEnvelope.envelopeInvalid) {
			return {
				ok: false,
				code: "ENVELOPE_VERSION",
				message: "Existing plugin-data envelope version is not supported",
			};
		}
		if (existingEnvelope.generationInvalid) {
			return {
				ok: false,
				code: "GENERATION_INVALID",
				message: "Existing generation metadata failed integrity validation",
			};
		}
		if (existingEnvelope.journalInvalid) {
			return {
				ok: false,
				code: "JOURNAL_SHAPE",
				message: "Existing operation journal is malformed; refusing to overwrite it",
			};
		}
		currentGeneration = existingEnvelope.generation;
		if (expectedGeneration !== undefined && expectedGeneration !== currentGeneration) {
			return {
				ok: false,
				code: "GENERATION_CONFLICT",
				message:
					"Stored library changed since this session loaded it; reload before writing to avoid overwriting newer data",
			};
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

	const nextGeneration = currentGeneration + 1;
	const baseEnvelope = {
		...preservedFields,
		schemaVersion: ENVELOPE_SCHEMA_VERSION,
		generation: nextGeneration,
		library: parsed.value,
		lastBackup,
		recoveryPoint,
		migrationBackup,
		journalEntries: [...journalEntries].slice(0, 50),
	};
	const envelope: PluginDataEnvelope = {
		...baseEnvelope,
		generationHash: integrityHash(JSON.stringify(baseEnvelope)),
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
			message:
				error instanceof Error
					? "Save completed but readback failed: " + error.message
					: "Save completed but readback failed",
		};
	}
	const readback = extractEnvelope(readbackRaw);
	const readbackText =
		typeof readback.libraryRaw === "string"
			? readback.libraryRaw
			: (JSON.stringify(readback.libraryRaw) ?? "");
	const readbackParsed = readback.journalInvalid ? null : parseSnapshot(readbackText);
	if (
		readback.backupInvalid ||
		readback.envelopeInvalid ||
		readback.generationInvalid ||
		readback.generation !== nextGeneration ||
		readback.generationHash !== envelope.generationHash ||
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
			message:
				"Save returned, but the committed generation did not pass readback verification",
		};
	}
	return {
		ok: true,
		code: "SAVED",
		message: "Library generation saved and verified by readback",
		generation: nextGeneration,
	};
}

/**
 * Extract (and validate/migrate) the per-note style assignments stored in
 * plugin data. Returns an empty structure when absent or malformed-shaped.
 */
export function extractNoteAssignments(raw: unknown): NoteAssignmentsData | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const value = (raw as Record<string, unknown>)[NOTE_ASSIGNMENTS_KEY];
	const normalized = normalizeNoteAssignments(value);
	return normalized.ok ? normalized.value : null;
}

export type LoadNoteAssignmentsResult =
	| {
			readonly ok: true;
			readonly code: "LOADED";
			readonly value: NoteAssignmentsData;
	  }
	| {
			readonly ok: false;
			readonly code: "LOAD_FAILED" | "INVALID_NOTE_ASSIGNMENTS";
			readonly message: string;
	  };

/**
 * Read per-note style assignments through the persistence boundary.
 * Missing or malformed legacy payloads retain the existing empty-state fallback;
 * a host read failure is returned explicitly so callers cannot overwrite unread data.
 */
export async function loadNoteAssignmentsFromPluginData(
	host: PluginDataHost,
): Promise<LoadNoteAssignmentsResult> {
	let raw: unknown;
	try {
		raw = await host.loadData();
	} catch (error) {
		return {
			ok: false,
			code: "LOAD_FAILED",
			message: error instanceof Error ? error.message : "Plugin data could not be read",
		};
	}

	const normalized = normalizeNoteAssignments(extractNoteAssignments(raw));
	if (!normalized.ok) {
		return {
			ok: false,
			code: "INVALID_NOTE_ASSIGNMENTS",
			message: normalized.message,
		};
	}
	return {
		ok: true,
		code: "LOADED",
		value: normalized.value,
	};
}

/**
 * Persist per-note style assignments into plugin data without touching the
 * library envelope. The generation counter and integrity hash are preserved
 * and recomputed so library saves keep passing readback verification.
 * Serialized through the same per-host write queue as library saves.
 */
export async function saveNoteAssignmentsToPluginData(
	host: PluginDataHost,
	assignments: NoteAssignmentsData,
): Promise<SaveLibraryResult> {
	const run = async (): Promise<SaveLibraryResult> => {
		let existingRaw: unknown;
		try {
			existingRaw = await host.loadData();
		} catch (error) {
			return {
				ok: false,
				code: "LOAD_FAILED",
				message: error instanceof Error ? error.message : "Plugin data could not be read",
			};
		}
		if (existingRaw && typeof existingRaw === "object" && !Array.isArray(existingRaw)) {
			const envelope = extractEnvelope(existingRaw);
			if (envelope.generationInvalid) {
				return {
					ok: false,
					code: "GENERATION_INVALID",
					message: "Existing generation metadata failed integrity validation",
				};
			}
			if (envelope.envelopeInvalid) {
				return {
					ok: false,
					code: "ENVELOPE_VERSION",
					message: "Existing plugin-data envelope version is not supported",
				};
			}
		}
		const root: Record<string, unknown> =
			existingRaw && typeof existingRaw === "object" && !Array.isArray(existingRaw)
				? { ...(existingRaw as Record<string, unknown>) }
				: {};
		root[NOTE_ASSIGNMENTS_KEY] = assignments;
		if (typeof root.generation === "number" && typeof root.generationHash === "string") {
			const { generationHash: _stored, ...body } = root;
			root.generationHash = integrityHash(JSON.stringify(body));
		}
		try {
			await host.saveData(root);
		} catch (error) {
			return {
				ok: false,
				code: "SAVE_FAILED",
				message: error instanceof Error ? error.message : "Plugin data save failed",
			};
		}
		let readback: unknown;
		try {
			readback = await host.loadData();
		} catch (error) {
			return {
				ok: false,
				code: "OUTCOME_UNKNOWN",
				message:
					error instanceof Error
						? "Save completed but readback failed: " + error.message
						: "Save completed but readback failed",
			};
		}
		const normalized = extractNoteAssignments(readback);
		if (
			!normalized ||
			JSON.stringify(normalized) !== JSON.stringify(assignments) ||
			extractEnvelope(readback).generationInvalid
		) {
			return {
				ok: false,
				code: "OUTCOME_UNKNOWN",
				message:
					"Save returned, but the committed assignments did not pass readback verification",
			};
		}
		return {
			ok: true,
			code: "SAVED",
			message: "Note assignments saved and verified by readback",
		};
	};
	const previous = hostWriteQueues.get(host);
	const operation = previous ? previous.then(run, run) : run();
	const pending = operation.catch((error: unknown) => ({
		ok: false,
		code: "SAVE_FAILED",
		message: error instanceof Error ? error.message : "Plugin data save failed",
	}));
	hostWriteQueues.set(host, pending);
	return pending.finally(() => {
		if (hostWriteQueues.get(host) === pending) hostWriteQueues.delete(host);
	});
}
