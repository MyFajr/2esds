/**
 * Persistent per-note style assignments (Package D, Stage 5.7).
 *
 * Versioned plugin-metadata structure keyed by vault-relative note path.
 * Stored in plugin data (NOT note frontmatter). Palette and Background are
 * independent, nullable branches; either may be set or cleared alone.
 */

export type NoteAssignmentKind = "palette" | "background";

export interface NoteAssignment {
	readonly paletteId: string | null;
	readonly backgroundId: string | null;
}

export interface NoteAssignmentsData {
	readonly version: number;
	readonly notes: Readonly<Record<string, NoteAssignment>>;
}

export const NOTE_ASSIGNMENTS_VERSION = 1;
export const NOTE_ASSIGNMENTS_KEY = "noteAssignments";

export type NormalizeNoteAssignmentsResult =
	| { readonly ok: true; readonly value: NoteAssignmentsData; readonly migrated: boolean }
	| { readonly ok: false; readonly message: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeAssignment(raw: unknown): NoteAssignment | null {
	if (!isPlainObject(raw)) return null;
	const paletteId =
		typeof raw.paletteId === "string" && raw.paletteId.length > 0 ? raw.paletteId : null;
	const backgroundId =
		typeof raw.backgroundId === "string" && raw.backgroundId.length > 0
			? raw.backgroundId
			: null;
	if (paletteId === null && backgroundId === null) return null;
	return { paletteId, backgroundId };
}

/**
 * Validate (and migrate) an unknown plugin-data payload into the current
 * assignments structure. Accepts version 1 and legacy unversioned entries;
 * silently drops malformed or empty entries. Never throws.
 */
export function normalizeNoteAssignments(input: unknown): NormalizeNoteAssignmentsResult {
	if (input === null || input === undefined) {
		return {
			ok: true,
			value: { version: NOTE_ASSIGNMENTS_VERSION, notes: {} },
			migrated: false,
		};
	}
	if (!isPlainObject(input)) {
		return { ok: false, message: "noteAssignments must be an object" };
	}
	const version = typeof input.version === "number" ? input.version : 0;
	if (version > NOTE_ASSIGNMENTS_VERSION) {
		return { ok: false, message: "noteAssignments version is newer than supported" };
	}
	const rawNotes = isPlainObject(input.notes) ? input.notes : {};
	const notes: Record<string, NoteAssignment> = {};
	for (const [path, value] of Object.entries(rawNotes)) {
		if (typeof path !== "string" || path.length === 0) continue;
		const assignment = normalizeAssignment(value);
		if (assignment) notes[path] = assignment;
	}
	return {
		ok: true,
		value: { version: NOTE_ASSIGNMENTS_VERSION, notes },
		migrated: version !== NOTE_ASSIGNMENTS_VERSION,
	};
}

export function getNoteAssignment(data: NoteAssignmentsData, path: string): NoteAssignment {
	return data.notes[path] ?? { paletteId: null, backgroundId: null };
}

function withAssignment(
	data: NoteAssignmentsData,
	path: string,
	kind: NoteAssignmentKind,
	id: string | null,
): NoteAssignmentsData {
	const current = getNoteAssignment(data, path);
	const next: NoteAssignment = {
		paletteId: kind === "palette" ? id : current.paletteId,
		backgroundId: kind === "background" ? id : current.backgroundId,
	};
	const notes = { ...data.notes };
	if (next.paletteId === null && next.backgroundId === null) {
		delete notes[path];
	} else {
		notes[path] = next;
	}
	return { version: NOTE_ASSIGNMENTS_VERSION, notes };
}

/** Set or clear (id = null) the palette branch for one note. */
export function withNotePalette(
	data: NoteAssignmentsData,
	path: string,
	paletteId: string | null,
): NoteAssignmentsData {
	return withAssignment(data, path, "palette", paletteId);
}

/** Set or clear (id = null) the background branch for one note. */
export function withNoteBackground(
	data: NoteAssignmentsData,
	path: string,
	backgroundId: string | null,
): NoteAssignmentsData {
	return withAssignment(data, path, "background", backgroundId);
}

/** Rename one note path; no-op when the old path has no assignment. */
export function renameNotePath(
	data: NoteAssignmentsData,
	oldPath: string,
	newPath: string,
): NoteAssignmentsData {
	const assignment = data.notes[oldPath];
	if (!assignment || oldPath === newPath) return data;
	const notes = { ...data.notes };
	delete notes[oldPath];
	notes[newPath] = assignment;
	return { version: NOTE_ASSIGNMENTS_VERSION, notes };
}

/** Remove assignments for the given note paths (note deleted). */
export function removeNotePaths(
	data: NoteAssignmentsData,
	paths: readonly string[],
): NoteAssignmentsData {
	const notes = { ...data.notes };
	let changed = false;
	for (const path of paths) {
		if (path in notes) {
			delete notes[path];
			changed = true;
		}
	}
	return changed ? { version: NOTE_ASSIGNMENTS_VERSION, notes } : data;
}

/** Remove every assignment that references a deleted library record. */
export function removeRecordReferences(
	data: NoteAssignmentsData,
	kind: NoteAssignmentKind,
	recordId: string,
): NoteAssignmentsData {
	const notes: Record<string, NoteAssignment> = {};
	let changed = false;
	for (const [path, assignment] of Object.entries(data.notes)) {
		const relevant = kind === "palette" ? assignment.paletteId : assignment.backgroundId;
		if (relevant === recordId) {
			const next: NoteAssignment = {
				paletteId: kind === "palette" ? null : assignment.paletteId,
				backgroundId: kind === "background" ? null : assignment.backgroundId,
			};
			if (next.paletteId !== null || next.backgroundId !== null) {
				notes[path] = next;
			}
			changed = true;
			continue;
		}
		notes[path] = assignment;
	}
	return changed ? { version: NOTE_ASSIGNMENTS_VERSION, notes } : data;
}

export function listAssignedPaths(data: NoteAssignmentsData): readonly string[] {
	return Object.keys(data.notes).sort();
}
