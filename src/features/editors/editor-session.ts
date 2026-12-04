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

	open(kind: EditorKind, draftId: string, name = ""): EditorDraft {
		const errors =
			kind === "palette" ? validatePaletteDraft(name) : validateBackgroundDraft(name);
		this.draft = {
			...createEmptyDraft(kind, draftId),
			name,
			dirty: false,
			errors,
		};
		return this.draft;
	}

	updateName(name: string): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		const errors =
			this.draft.kind === "palette"
				? validatePaletteDraft(name)
				: validateBackgroundDraft(name);
		this.draft = {
			...this.draft,
			name,
			dirty: true,
			errors,
		};
		return this.draft;
	}

	close(): void {
		this.draft = null;
	}
}
