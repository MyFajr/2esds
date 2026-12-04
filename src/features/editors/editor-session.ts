import {
	createEmptyDraft,
	validateBackgroundDraft,
	validatePaletteDraft,
	type EditorDraft,
	type EditorKind,
} from "./types";

export class EditorSession {
	private draft: EditorDraft | null = null;

	getDraft(): EditorDraft | null {
		return this.draft;
	}

	open(kind: EditorKind, draftId: string, name = "", notes = ""): EditorDraft {
		const validated =
			kind === "palette"
				? validatePaletteDraft(name, notes)
				: validateBackgroundDraft(name, notes);
		this.draft = {
			...createEmptyDraft(kind, draftId),
			name,
			notes,
			dirty: false,
			errors: validated.errors,
			fieldErrors: validated.fieldErrors,
		};
		return this.draft;
	}

	updateName(name: string): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		return this.write({ name, dirty: true });
	}

	updateNotes(notes: string): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		return this.write({ notes, dirty: true });
	}

	private write(patch: Partial<Pick<EditorDraft, "name" | "notes" | "dirty">>): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		const name = patch.name ?? this.draft.name;
		const notes = patch.notes ?? this.draft.notes;
		const validated =
			this.draft.kind === "palette"
				? validatePaletteDraft(name, notes)
				: validateBackgroundDraft(name, notes);
		this.draft = {
			...this.draft,
			name,
			notes,
			dirty: patch.dirty ?? this.draft.dirty,
			errors: validated.errors,
			fieldErrors: validated.fieldErrors,
		};
		return this.draft;
	}

	close(): void {
		this.draft = null;
	}
}
