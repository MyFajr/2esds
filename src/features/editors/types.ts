import { semanticClassIds, type SemanticClassId } from "../../core/semantic-classes/ids";
import type { LibraryKind } from "../navigation/types";

export type EditorKind = LibraryKind;

export type EditorStatus = "pristine" | "dirty" | "valid" | "invalid" | "closed";

export interface PaletteRoleDraft {
	readonly color: string;
}

export interface BackgroundLayerDraft {
	readonly id: string;
	readonly effectType: string;
	readonly opacity: number;
	readonly order: number;
}

export interface EditorDraft {
	readonly kind: EditorKind;
	readonly draftId: string;
	readonly name: string;
	readonly notes: string;
	readonly dirty: boolean;
	readonly status: EditorStatus;
	readonly errors: readonly string[];
	readonly fieldErrors: Readonly<Record<string, string>>;
	readonly roleColors: Readonly<Partial<Record<SemanticClassId, PaletteRoleDraft>>>;
	readonly layers: readonly BackgroundLayerDraft[];
	readonly baseColor: string;
	readonly baseRevision: number | null;
}

export function createEmptyDraft(kind: EditorKind, draftId: string): EditorDraft {
	return {
		kind,
		draftId,
		name: "",
		notes: "",
		dirty: false,
		status: "pristine",
		errors: [],
		fieldErrors: {},
		roleColors: {},
		layers:
			kind === "background"
				? [{ id: "layer-1", effectType: "solid", opacity: 1, order: 0 }]
				: [],
		baseColor: "#000000",
		baseRevision: null,
	};
}

export function validatePaletteDraft(
	name: string,
	notes: string,
	roleColors: Readonly<Partial<Record<SemanticClassId, PaletteRoleDraft>>>,
): { errors: string[]; fieldErrors: Record<string, string> } {
	const fieldErrors: Record<string, string> = {};
	if (!name.trim()) fieldErrors.name = "Palette name is required.";
	else if (name.length > 80) fieldErrors.name = "Palette name must be at most 80 characters.";
	if (notes.length > 500) fieldErrors.notes = "Notes must be at most 500 characters.";
	for (const key of Object.keys(roleColors)) {
		if (!(semanticClassIds as readonly string[]).includes(key)) {
			fieldErrors[`role.${key}`] = "Unknown semantic role — not in approved 30 IDs.";
		} else {
			const color = roleColors[key as SemanticClassId]?.color ?? "";
			if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
				fieldErrors[`role.${key}.color`] = "Color must be #RRGGBB.";
			}
		}
	}
	return { errors: Object.values(fieldErrors), fieldErrors };
}

export function validateBackgroundDraft(
	name: string,
	notes: string,
	baseColor: string,
	layers: readonly BackgroundLayerDraft[],
): { errors: string[]; fieldErrors: Record<string, string> } {
	const fieldErrors: Record<string, string> = {};
	if (!name.trim()) fieldErrors.name = "Background name is required.";
	else if (name.length > 80) fieldErrors.name = "Background name must be at most 80 characters.";
	if (notes.length > 500) fieldErrors.notes = "Notes must be at most 500 characters.";
	if (!/^#[0-9A-Fa-f]{6}$/.test(baseColor)) {
		fieldErrors.baseColor = "Base color must be #RRGGBB.";
	}
	if (layers.length === 0) fieldErrors.layers = "At least one layer is required.";
	for (const layer of layers) {
		if (layer.opacity < 0 || layer.opacity > 1) {
			fieldErrors[`layer.${layer.id}.opacity`] = "Opacity must be 0..1.";
		}
	}
	return { errors: Object.values(fieldErrors), fieldErrors };
}

export { semanticClassIds };
