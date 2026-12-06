import {
	isActivityEvent,
	isLibraryPreferences,
	isLibraryRecord,
	isRecentEvent,
	isTrashRecord,
} from "./package-format";
import {
	CURRENT_SCHEMA_VERSION,
	type ActivityEvent,
	type LibraryPreferences,
	type TrashRecord,
} from "./types";
import type { LibrarySnapshot, ObjectVersionSnapshot, UndoRedoEntry } from "./library-repository";

export interface DurableWriteResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
	readonly bytes?: number;
}

/** Pure serialize — no I/O. */
export function serializeSnapshot(snapshot: LibrarySnapshot): string {
	return `${JSON.stringify(snapshot, null, 2)}\n`;
}

export function parseSnapshot(
	raw: string,
): { ok: true; value: LibrarySnapshot } | { ok: false; code: string; message: string } {
	let data: unknown;
	try {
		data = JSON.parse(raw) as unknown;
	} catch {
		return { ok: false, code: "JSON_PARSE", message: "Invalid JSON" };
	}
	if (!data || typeof data !== "object") {
		return { ok: false, code: "SHAPE", message: "Root must be object" };
	}
	const root = data as Record<string, unknown>;
	if (
		typeof root.schemaVersion !== "number" ||
		!Number.isInteger(root.schemaVersion) ||
		root.schemaVersion < 0
	) {
		return {
			ok: false,
			code: "SCHEMA_VERSION",
			message: "Missing or invalid schemaVersion",
		};
	}
	if (root.schemaVersion > CURRENT_SCHEMA_VERSION) {
		return {
			ok: false,
			code: "SCHEMA_TOO_NEW",
			message: "Snapshot newer than runtime",
		};
	}
	if (!Array.isArray(root.records) || !Array.isArray(root.recents)) {
		return {
			ok: false,
			code: "SHAPE",
			message: "records/recents must be arrays",
		};
	}
	if (
		root.schemaVersion >= 2 &&
		(!isLibraryPreferences(root.preferences) ||
			!Array.isArray(root.trashRecords) ||
			!root.trashRecords.every(isTrashRecord) ||
			!Array.isArray(root.activityEvents) ||
			!root.activityEvents.every(isActivityEvent))
	) {
		return {
			ok: false,
			code: "SCHEMA_V2_FIELDS",
			message: "Schema v2 requires valid preferences, trashRecords and activityEvents",
		};
	}
	if (!root.records.every(isLibraryRecord)) {
		return {
			ok: false,
			code: "RECORD_SHAPE",
			message: "Snapshot contains an invalid record",
		};
	}
	if (!root.recents.every(isRecentEvent)) {
		return {
			ok: false,
			code: "RECENTS_SHAPE",
			message: "Snapshot contains an invalid recent event",
		};
	}
	return {
		ok: true,
		value: {
			schemaVersion: root.schemaVersion,
			records: root.records,
			recents: root.recents,
			...(root.preferences ? { preferences: root.preferences as LibraryPreferences } : {}),
			...(Array.isArray(root.trashRecords)
				? { trashRecords: root.trashRecords as TrashRecord[] }
				: {}),
			...(Array.isArray(root.activityEvents)
				? { activityEvents: root.activityEvents as ActivityEvent[] }
				: {}),
			...(Array.isArray(root.objectVersions)
				? { objectVersions: root.objectVersions as ObjectVersionSnapshot[] }
				: {}),
			...(Array.isArray(root.undoEntries)
				? { undoEntries: root.undoEntries as UndoRedoEntry[] }
				: {}),
			...(Array.isArray(root.redoEntries)
				? { redoEntries: root.redoEntries as UndoRedoEntry[] }
				: {}),
		},
	};
}

/**
 * Atomic write helper for adapters: write temp, then rename into place.
 * `writeFile` / `rename` injected so Obsidian/Node hosts stay interchangeable.
 */
export async function atomicWriteText(
	targetPath: string,
	content: string,
	io: {
		writeFile: (path: string, data: string) => Promise<void>;
		rename: (from: string, to: string) => Promise<void>;
		remove?: (path: string) => Promise<void>;
	},
): Promise<DurableWriteResult> {
	const tempPath = `${targetPath}.${Date.now()}.tmp`;
	try {
		await io.writeFile(tempPath, content);
		await io.rename(tempPath, targetPath);
		return {
			ok: true,
			code: "WRITTEN",
			message: "Atomic write complete",
			bytes: content.length,
		};
	} catch (error) {
		if (io.remove) {
			try {
				await io.remove(tempPath);
			} catch {
				// best-effort cleanup
			}
		}
		return {
			ok: false,
			code: "WRITE_FAILED",
			message: error instanceof Error ? error.message : "Write failed",
		};
	}
}

/** In-memory filesystem for unit tests of atomic write. */
export class MemoryFileSystem {
	readonly files = new Map<string, string>();

	async writeFile(path: string, data: string): Promise<void> {
		this.files.set(path, data);
	}

	async rename(from: string, to: string): Promise<void> {
		const data = this.files.get(from);
		if (data === undefined) throw new Error(`missing temp ${from}`);
		this.files.set(to, data);
		this.files.delete(from);
	}

	async remove(path: string): Promise<void> {
		this.files.delete(path);
	}

	read(path: string): string | null {
		return this.files.get(path) ?? null;
	}
}
