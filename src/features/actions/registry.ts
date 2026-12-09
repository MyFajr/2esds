import {
	ACTION_RECORDS,
	PERSISTENT_WRITE_ACTION_IDS,
	type ActionId,
	type ActionRecord,
	resolveActionId,
} from "./canonical-registry";
import type { ActionAvailability, ActionContext } from "./types";

export function listActionRecords(): readonly ActionRecord[] {
	return ACTION_RECORDS;
}

export function getActionRecord(id: string): ActionRecord | null {
	const canonical = resolveActionId(id);
	if (!canonical) return null;
	return ACTION_RECORDS.find((record) => record.id === canonical) ?? null;
}

export function availabilityFor(
	id: string,
	ctx: ActionContext,
	handlerRegistered: boolean,
): ActionAvailability {
	const directRecord = ACTION_RECORDS.find((candidate) => candidate.id === id);
	if (directRecord?.deprecatedAliasOf !== undefined) return "hidden";
	const record = directRecord ?? getActionRecord(id);
	if (!record) return "hidden";
	if (record.minStage > ctx.stageCeiling) return "hidden";
	if (
		id === "action.backup.cancel" ||
		id === "action.category.update-metadata" ||
		id === "action.search.history.clear" ||
		id === "action.editor.preview" ||
		id === "action.settings.hotkey.configure"
	) {
		return "hidden";
	}
	if (id === "action.import.cancel" && ctx.activeImport !== true) return "hidden";
	if (id === "action.export.cancel" && ctx.activeExport !== true) return "hidden";
	if (!handlerRegistered) return "disabled";
	if (
		ctx.hasDurableStorage === false &&
		PERSISTENT_WRITE_ACTION_IDS.has(record.id) &&
		!(record.id === "action.object.create" && ctx.stageCeiling === 6)
	) {
		return "disabled";
	}
	if (id === "action.palette.apply" || id === "action.background.apply") {
		return ctx.canApplyPreview ? "enabled" : "disabled";
	}
	if (id === "action.selection.clear") {
		return ctx.hasPaletteSelection || ctx.hasBackgroundSelection ? "enabled" : "disabled";
	}
	return "enabled";
}

export { resolveActionId };
export type { ActionId, ActionRecord };
export { getActionVisualMetadata, listActionIconKeys } from "./action-visual-metadata";
export type { ActionVisualMetadata } from "./action-visual-metadata";

export { getActionInteractionPolicy } from "./action-interaction-policy";
export type {
	ActionInteractionPolicy,
	AvailabilityRule,
	CancelRule,
	ConfirmationRule,
	RetryRule,
	UndoRule,
} from "./action-interaction-policy";
