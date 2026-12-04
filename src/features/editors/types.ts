import { semanticClassIds, type SemanticClassId } from "../../core/semantic-classes/ids";
import type { LibraryKind } from "../navigation/types";

export type EditorKind = LibraryKind;

export type EditorStatus = "pristine" | "dirty" | "valid" | "invalid" | "conflict" | "closed";

export interface PaletteRoleDraft {
	readonly color: string;
}

export interface BackgroundLayerDraft {
	readonly id: string;
	readonly effectType: string;
	readonly opacity: number;
	readonly order: number;
}

/** Machine-readable validation issue — message is not the identity. */
export interface ValidationIssue {
	readonly code: string;
	readonly fieldPath: string;
	readonly severity: "error" | "warning";
	readonly messageKey: string;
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
	readonly issues: readonly ValidationIssue[];
	readonly roleColors: Readonly<Partial<Record<SemanticClassId, PaletteRoleDraft>>>;
	readonly layers: readonly BackgroundLayerDraft[];
	readonly baseColor: string;
	/** Fixture/base revision for conflict simulation (Stage 7 owns real storage). */
	readonly baseRevision: number | null;
	/** Latest known store revision from fixture — conflict when > baseRevision. */
	readonly knownStoreRevision: number | null;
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
		issues: [],
		roleColors: {},
		layers:
			kind === "background"
				? [{ id: "layer-1", effectType: "solid", opacity: 1, order: 0 }]
				: [],
		baseColor: "#000000",
		baseRevision: null,
		knownStoreRevision: null,
	};
}

function issue(
	code: string,
	fieldPath: string,
	messageKey: string,
	severity: "error" | "warning" = "error",
): ValidationIssue {
	return { code, fieldPath, severity, messageKey };
}

export function validatePaletteDraft(
	name: string,
	notes: string,
	roleColors: Readonly<Partial<Record<SemanticClassId, PaletteRoleDraft>>>,
): { errors: string[]; fieldErrors: Record<string, string>; issues: ValidationIssue[] } {
	const fieldErrors: Record<string, string> = {};
	const issues: ValidationIssue[] = [];
	if (!name.trim()) {
		fieldErrors.name = "Palette name is required.";
		issues.push(issue("PALETTE_NAME_REQUIRED", "name", "ui.validation.palette.name.required"));
	} else if (name.length > 80) {
		fieldErrors.name = "Palette name must be at most 80 characters.";
		issues.push(issue("PALETTE_NAME_TOO_LONG", "name", "ui.validation.palette.name.too_long"));
	}
	if (notes.length > 500) {
		fieldErrors.notes = "Notes must be at most 500 characters.";
		issues.push(
			issue("PALETTE_NOTES_TOO_LONG", "notes", "ui.validation.palette.notes.too_long"),
		);
	}
	for (const key of Object.keys(roleColors)) {
		if (!(semanticClassIds as readonly string[]).includes(key)) {
			fieldErrors[`role.${key}`] = "Unknown semantic role — not in approved 30 IDs.";
			issues.push(
				issue("PALETTE_ROLE_UNKNOWN", `role.${key}`, "ui.validation.palette.role.unknown"),
			);
		} else {
			const color = roleColors[key as SemanticClassId]?.color ?? "";
			if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
				fieldErrors[`role.${key}.color`] = "Color must be #RRGGBB.";
				issues.push(
					issue(
						"PALETTE_ROLE_COLOR_FORMAT",
						`role.${key}.color`,
						"ui.validation.palette.role.color_format",
					),
				);
			}
		}
	}
	return { errors: Object.values(fieldErrors), fieldErrors, issues };
}

export function validateBackgroundDraft(
	name: string,
	notes: string,
	baseColor: string,
	layers: readonly BackgroundLayerDraft[],
): { errors: string[]; fieldErrors: Record<string, string>; issues: ValidationIssue[] } {
	const fieldErrors: Record<string, string> = {};
	const issues: ValidationIssue[] = [];
	if (!name.trim()) {
		fieldErrors.name = "Background name is required.";
		issues.push(
			issue("BACKGROUND_NAME_REQUIRED", "name", "ui.validation.background.name.required"),
		);
	} else if (name.length > 80) {
		fieldErrors.name = "Background name must be at most 80 characters.";
		issues.push(
			issue("BACKGROUND_NAME_TOO_LONG", "name", "ui.validation.background.name.too_long"),
		);
	}
	if (notes.length > 500) {
		fieldErrors.notes = "Notes must be at most 500 characters.";
		issues.push(
			issue("BACKGROUND_NOTES_TOO_LONG", "notes", "ui.validation.background.notes.too_long"),
		);
	}
	if (!/^#[0-9A-Fa-f]{6}$/.test(baseColor)) {
		fieldErrors.baseColor = "Base color must be #RRGGBB.";
		issues.push(
			issue(
				"BACKGROUND_BASE_COLOR_FORMAT",
				"baseColor",
				"ui.validation.background.base_color.format",
			),
		);
	}
	if (layers.length === 0) {
		fieldErrors.layers = "At least one layer is required.";
		issues.push(
			issue("BACKGROUND_LAYERS_EMPTY", "layers", "ui.validation.background.layers.empty"),
		);
	}
	for (const layer of layers) {
		if (layer.opacity < 0 || layer.opacity > 1) {
			fieldErrors[`layer.${layer.id}.opacity`] = "Opacity must be 0..1.";
			issues.push(
				issue(
					"BACKGROUND_LAYER_OPACITY_RANGE",
					`layer.${layer.id}.opacity`,
					"ui.validation.background.layer.opacity_range",
				),
			);
		}
	}
	return { errors: Object.values(fieldErrors), fieldErrors, issues };
}

export function detectRevisionConflict(
	baseRevision: number | null,
	knownStoreRevision: number | null,
): boolean {
	if (baseRevision === null || knownStoreRevision === null) return false;
	return knownStoreRevision > baseRevision;
}

export { semanticClassIds };
