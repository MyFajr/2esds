import type { SemanticClassId } from "../../core/semantic-classes/ids";
import {
	createEmptyDraft,
	detectRevisionConflict,
	validateBackgroundDraft,
	validatePaletteDraft,
	type BackgroundLayerDraft,
	type EditorDraft,
	type EditorKind,
	type PaletteRoleDraft,
} from "./types";

export class EditorSession {
	private draft: EditorDraft | null = null;

	getDraft(): EditorDraft | null {
		return this.draft;
	}

	open(
		kind: EditorKind,
		draftId: string,
		name = "",
		notes = "",
		options: { baseRevision?: number | null; knownStoreRevision?: number | null } = {},
	): EditorDraft {
		const base = createEmptyDraft(kind, draftId);
		return this.commit({
			...base,
			name,
			notes,
			dirty: false,
			baseRevision: options.baseRevision ?? null,
			knownStoreRevision: options.knownStoreRevision ?? null,
		});
	}

	updateName(name: string): EditorDraft {
		return this.patch({ name, dirty: true });
	}

	updateNotes(notes: string): EditorDraft {
		return this.patch({ notes, dirty: true });
	}

	updateBaseColor(baseColor: string): EditorDraft {
		if (!this.draft || this.draft.kind !== "background") {
			throw new Error("Base color is only valid on Background drafts.");
		}
		return this.patch({ baseColor, dirty: true });
	}

	setRoleColor(role: SemanticClassId, color: string): EditorDraft {
		if (!this.draft || this.draft.kind !== "palette") {
			throw new Error("Role colors are only valid on Palette drafts.");
		}
		const roleColors = {
			...this.draft.roleColors,
			[role]: { color } satisfies PaletteRoleDraft,
		};
		return this.patch({ roleColors, dirty: true });
	}

	setLayers(layers: readonly BackgroundLayerDraft[]): EditorDraft {
		if (!this.draft || this.draft.kind !== "background") {
			throw new Error("Layers are only valid on Background drafts.");
		}
		return this.patch({ layers, dirty: true });
	}

	/** Simulate store advancing past baseRevision (fixture conflict). */
	setKnownStoreRevision(knownStoreRevision: number): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		return this.commit({ ...this.draft, knownStoreRevision });
	}

	close(): void {
		this.draft = null;
	}

	private patch(partial: Partial<EditorDraft>): EditorDraft {
		if (!this.draft) throw new Error("No editor draft is open.");
		return this.commit({ ...this.draft, ...partial });
	}

	private commit(next: EditorDraft): EditorDraft {
		const validated =
			next.kind === "palette"
				? validatePaletteDraft(next.name, next.notes, next.roleColors)
				: validateBackgroundDraft(next.name, next.notes, next.baseColor, next.layers);
		const conflict = detectRevisionConflict(next.baseRevision, next.knownStoreRevision);
		let resolvedStatus: EditorDraft["status"];
		if (conflict) resolvedStatus = "conflict";
		else if (validated.errors.length > 0) resolvedStatus = "invalid";
		else if (next.dirty) resolvedStatus = "dirty";
		else if (next.name) resolvedStatus = "valid";
		else resolvedStatus = "pristine";
		this.draft = {
			...next,
			errors: validated.errors,
			fieldErrors: validated.fieldErrors,
			issues: validated.issues,
			status: resolvedStatus,
		};
		return this.draft;
	}
}
