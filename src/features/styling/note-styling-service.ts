/**
 * Note styling service (Package D): connects StylingController, per-note
 * assignments and the active note. Draft previews apply to the current note
 * without touching saved assignment records until the draft is saved.
 */

import type { StyleSession } from "../../core/visualization/apply";
import type { StylingController } from "./styling-controller";
import {
	getNoteAssignment,
	removeNotePaths,
	renameNotePath,
	withNoteBackground,
	withNotePalette,
	removeRecordReferences,
	type NoteAssignmentsData,
	type NoteAssignmentKind,
} from "./note-assignments";

export type StylingRecordKind = Extract<NoteAssignmentKind, "palette" | "background">;

export interface NoteStylingPorts {
	/** Vault-relative path of the active markdown note, or null. */
	readonly getActiveNotePath: () => string | null;
	/** Resolves current record data for restore; null when record is gone. */
	readonly getRecordData: (kind: StylingRecordKind, id: string) => unknown;
	readonly controller: StylingController;
	/** Refresh reading-view/live-preview surfaces for the current session. */
	readonly onSessionChanged: (session: StyleSession | null) => void;
	readonly loadSaved: () => NoteAssignmentsData;
	readonly save: (data: NoteAssignmentsData) => Promise<boolean>;
}

export interface NoteStylingResult {
	readonly ok: boolean;
	readonly message: string;
}

interface PendingAssignment {
	path: string;
	paletteId: string | null;
	backgroundId: string | null;
}

// prettier-ignore
export class NoteStylingService {
	private saved: NoteAssignmentsData;
	private pending: PendingAssignment | null = null;
	private readonly ports: NoteStylingPorts;

	constructor(ports: NoteStylingPorts, saved?: NoteAssignmentsData) {
		this.ports = ports;
		this.saved = saved ?? ports.loadSaved();
	}

	getSavedData(): NoteAssignmentsData {
		return this.saved;
	}

	getPending(): PendingAssignment | null {
		return this.pending;
	}

	/**
	 * Preview a draft on the current note (session only, nothing persisted).
	 * The pending assignment is committed later by commitPending on Save.
	 * recordId is the record being edited, or null for an unsaved draft.
	 */
	previewDraft(
		kind: StylingRecordKind,
		data: unknown,
		recordId: string | null,
	): NoteStylingResult {
		const path = this.ports.getActiveNotePath();
		if (!path) {
			return { ok: false, message: "No active note; open a note to preview styling" };
		}
		const applied =
			kind === "palette" ? this.ports.controller.setPalette(data) : this.ports.controller.setBackground(data);
		if (!applied) {
			return { ok: false, message: "Styling validation failed; nothing was applied" };
		}
		const current =
			this.pending && this.pending.path === path
				? this.pending
				: { path, paletteId: null, backgroundId: null };
		this.pending =
			kind === "palette"
				? { ...current, paletteId: recordId }
				: { ...current, backgroundId: recordId };
		this.ports.onSessionChanged(this.ports.controller.getState().session);
		return { ok: true, message: "Draft applied to the current note preview" };
	}

	/**
	 * Apply a saved library record to the active note and persist the assignment.
	 * Does not use the editor draft path.
	 */
	async applySaved(kind: StylingRecordKind, recordId: string): Promise<NoteStylingResult> {
		const path = this.ports.getActiveNotePath();
		if (!path) {
			return { ok: false, message: "No active note; open a note to apply styling" };
		}
		const data = this.ports.getRecordData(kind, recordId);
		if (data == null) {
			return { ok: false, message: "Record not found; nothing was applied" };
		}
		const prev = { saved: this.saved, pending: this.pending };
		const prevControllerState = this.ports.controller.getState();
		const applied =
			kind === "palette"
				? this.ports.controller.setPalette(data)
				: this.ports.controller.setBackground(data);
		if (!applied) {
			return { ok: false, message: "Styling validation failed; nothing was applied" };
		}
		this.saved =
			kind === "palette"
				? withNotePalette(this.saved, path, recordId)
				: withNoteBackground(this.saved, path, recordId);
		if (this.pending && this.pending.path === path) {
			this.pending =
				kind === "palette"
					? { ...this.pending, paletteId: null }
					: { ...this.pending, backgroundId: null };
		}
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
			this.restoreControllerBranch(kind, prevControllerState);
			this.ports.onSessionChanged(this.ports.controller.getState().session);
			return { ok: false, message: "Assignment persistence failed; session state restored" };
		}
		this.ports.onSessionChanged(this.ports.controller.getState().session);
		return { ok: true, message: "Saved object applied to the current note" };
	}

	/**
	 * Remove one branch from the current note immediately (session + saved
	 * record). Pending preview assignment for that branch is dropped too.
	 * On persistence failure the whole removal is rolled back so that the
	 * in-memory state matches the persisted state again.
	 */
	async unapply(kind: StylingRecordKind): Promise<NoteStylingResult> {
		const path = this.ports.getActiveNotePath();
		if (!path) {
			return { ok: false, message: "No active note; nothing was removed" };
		}
		const prev = { saved: this.saved, pending: this.pending };
		const prevControllerState = this.ports.controller.getState();
		const cleared = kind === "palette" ? this.ports.controller.clearPalette() : this.ports.controller.clearBackground();
		if (!cleared) {
			return { ok: false, message: "Nothing is applied for this branch" };
		}
		if (this.pending && this.pending.path === path) {
			this.pending =
				kind === "palette"
					? { ...this.pending, paletteId: null }
					: { ...this.pending, backgroundId: null };
		}
		this.saved =
			kind === "palette"
				? withNotePalette(this.saved, path, null)
				: withNoteBackground(this.saved, path, null);
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
			this.restoreControllerBranch(kind, prevControllerState);
			this.ports.onSessionChanged(this.ports.controller.getState().session);
			return { ok: false, message: "Branch removal was not persisted; session state restored" };
		}
		this.ports.onSessionChanged(this.ports.controller.getState().session);
		return { ok: true, message: "Branch removed from the current note" };
	}

	/** Restore one controller branch from a captured state snapshot. */
	private restoreControllerBranch(
		kind: StylingRecordKind,
		snapshot: ReturnType<StylingController["getState"]>,
	): void {
		const data = kind === "palette" ? snapshot.lastPaletteData : snapshot.lastBackgroundData;
		if (kind === "palette") {
			if (data === null) {
				this.ports.controller.clearPalette();
			} else {
				this.ports.controller.setPalette(data);
			}
		} else {
			if (data === null) {
				this.ports.controller.clearBackground();
			} else {
				this.ports.controller.setBackground(data);
			}
		}
	}

	/**
	 * Commit a pending draft preview as the saved assignment for the record
	 * that was just saved. Called after action.editor.save succeeded.
	 */
	async commitPending(kind: StylingRecordKind, recordId: string): Promise<boolean> {
		const path = this.ports.getActiveNotePath();
		if (!path || !recordId) return false;
		if (!this.pending || this.pending.path !== path) return false;
		const prev = { saved: this.saved, pending: this.pending };
		const assignedId =
			kind === "palette" ? this.pending.paletteId : this.pending.backgroundId;
		this.saved =
			kind === "palette"
				? withNotePalette(this.saved, path, assignedId ?? recordId)
				: withNoteBackground(this.saved, path, assignedId ?? recordId);
		const nextPending =
			kind === "palette"
				? { ...this.pending, paletteId: null }
				: { ...this.pending, backgroundId: null };
		this.pending = nextPending.paletteId === null && nextPending.backgroundId === null ? null : nextPending;
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
		}
		return persisted;
	}

	/** Restore saved assignments for the active note (leaf change / reopen). */
	async restoreForActiveNote(): Promise<void> {
		const path = this.ports.getActiveNotePath();
		if (!path) return;
		const assignment = getNoteAssignment(this.saved, path);
		this.ports.controller.deactivate();
		this.pending = null;

		const paletteData = assignment.paletteId
			? this.ports.getRecordData("palette", assignment.paletteId)
			: null;
		const backgroundData = assignment.backgroundId
			? this.ports.getRecordData("background", assignment.backgroundId)
			: null;

		const prevSaved = this.saved;
		let needsSave = false;
		if (assignment.paletteId && paletteData === null) {
			this.saved = withNotePalette(this.saved, path, null);
			needsSave = true;
		}
		if (assignment.backgroundId && backgroundData === null) {
			this.saved = withNoteBackground(this.saved, path, null);
			needsSave = true;
		}
		if (needsSave) {
			const persisted = await this.ports.save(this.saved);
			if (!persisted) {
				this.saved = prevSaved;
			}
		}

		if (paletteData !== null) this.ports.controller.setPalette(paletteData);
		if (backgroundData !== null) this.ports.controller.setBackground(backgroundData);
		this.ports.onSessionChanged(this.ports.controller.getState().session);
	}

	async handleRename(oldPath: string, newPath: string): Promise<void> {
		const next = renameNotePath(this.saved, oldPath, newPath);
		if (next === this.saved) return;
		const prev = { saved: this.saved, pending: this.pending };
		this.saved = next;
		if (this.pending?.path === oldPath) {
			this.pending = { ...this.pending, path: newPath };
		}
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
		}
	}


	async removeRecordReferences(
		kind: StylingRecordKind,
		recordId: string,
	): Promise<boolean> {
		const next = removeRecordReferences(this.saved, kind, recordId);
		if (next === this.saved) return true;
		const prev = { saved: this.saved, pending: this.pending };
		this.saved = next;
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
			return false;
		}
		return true;
	}

	async handleDelete(path: string): Promise<void> {
		const next = removeNotePaths(this.saved, [path]);
		if (next === this.saved) return;
		const prev = { saved: this.saved, pending: this.pending };
		this.saved = next;
		if (this.pending?.path === path) {
			this.pending = null;
		}
		const persisted = await this.ports.save(this.saved);
		if (!persisted) {
			this.saved = prev.saved;
			this.pending = prev.pending;
		}
	}
};
