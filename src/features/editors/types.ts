import type { LibraryKind } from "../navigation/types";

export type EditorKind = LibraryKind;

export interface EditorDraft {
	readonly kind: EditorKind;
	readonly draftId: string;
	readonly name: string;
	/** Free-text notes — not Background layers / not Palette semantic roles. */
	readonly notes: string;
	readonly dirty: boolean;
	readonly errors: readonly string[];
	readonly fieldErrors: Readonly<Record<string, string>>;
}

export function createEmptyDraft(kind: EditorKind, draftId: string): EditorDraft {
	return {
		kind,
		draftId,
		name: "",
		notes: "",
		dirty: false,
		errors: [],
		fieldErrors: {},
	};
}

export function validatePaletteDraft(
	name: string,
	notes: string,
): {
	errors: string[];
	fieldErrors: Record<string, string>;
} {
	const fieldErrors: Record<string, string> = {};
	if (!name.trim()) fieldErrors.name = "Palette name is required.";
	else if (name.length > 80) fieldErrors.name = "Palette name must be at most 80 characters.";
	if (notes.length > 500) fieldErrors.notes = "Notes must be at most 500 characters.";
	// Explicit: Background layer payloads are rejected by absence of API.
	return { errors: Object.values(fieldErrors), fieldErrors };
}

export function validateBackgroundDraft(
	name: string,
	notes: string,
): {
	errors: string[];
	fieldErrors: Record<string, string>;
} {
	const fieldErrors: Record<string, string> = {};
	if (!name.trim()) fieldErrors.name = "Background name is required.";
	else if (name.length > 80) fieldErrors.name = "Background name must be at most 80 characters.";
	if (notes.length > 500) fieldErrors.notes = "Notes must be at most 500 characters.";
	// Explicit: Palette semantic role fields are not part of this draft model.
	return { errors: Object.values(fieldErrors), fieldErrors };
}
