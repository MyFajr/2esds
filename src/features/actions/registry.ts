import {
	ACTION_RECORDS,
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
	const record = getActionRecord(id);
	if (!record) return "hidden";
	if (record.minStage > ctx.stageCeiling) return "hidden";
	if (!handlerRegistered) return "disabled";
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
