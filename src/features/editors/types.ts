import type { LibraryKind } from "../navigation/types";

export type EditorKind = LibraryKind;

export interface EditorDraft {
	readonly kind: EditorKind;
	readonly draftId: string;
	readonly name: string;
	readonly dirty: boolean;
	readonly errors: readonly string[];
}

export function createEmptyDraft(kind: EditorKind, draftId: string): EditorDraft {
	return {
		kind,
		draftId,
		name: "",
		dirty: false,
		errors: [],
	};
}

/** Palette draft never accepts Background layer fields. */
export function validatePaletteDraft(name: string): string[] {
	const errors: string[] = [];
	if (!name.trim()) errors.push("Palette name is required.");
	if (name.length > 80) errors.push("Palette name must be at most 80 characters.");
	return errors;
}

/** Background draft never accepts Palette semantic roles. */
export function validateBackgroundDraft(name: string): string[] {
	const errors: string[] = [];
	if (!name.trim()) errors.push("Background name is required.");
	if (name.length > 80) errors.push("Background name must be at most 80 characters.");
	return errors;
}
