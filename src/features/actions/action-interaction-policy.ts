import { ACTION_RECORDS, type ActionId } from "./canonical-registry";
import { getActionVisualMetadata, listMessageKeys } from "./action-visual-metadata";

export type ConfirmationRule =
	"required-handler-gate" | "prompt-key-declared-no-handler-gate" | "not-declared";
export type UndoRule =
	"editor-undo-control" | "operation-undo-control" | "operation-redo-control" | "not-declared";
export type RetryRule = "not-declared";
export type CancelRule =
	| "active-import-only"
	| "active-export-only"
	| "not-applicable-no-active-backup"
	| "not-applicable";
export type AvailabilityRule =
	| "stage-and-handler"
	| "preview-capability"
	| "selection-required"
	| "active-import-only"
	| "active-export-only"
	| "hidden-not-applicable"
	| "deprecated-alias-to-canonical";

export interface ActionInteractionPolicy {
	readonly availability: AvailabilityRule;
	readonly confirmation: ConfirmationRule;
	readonly undo: UndoRule;
	readonly retry: RetryRule;
	readonly cancel: CancelRule;
	readonly messageKeys: readonly string[];
}

/** Confirmed in the actual registered handler via ctx.input.confirmed === true. */
const HANDLER_CONFIRMATION_GATES = new Set<ActionId>([
	"action.object.trash",
	"action.selection.trash",
	"action.category.merge",
	"action.category.trash",
	"action.backup.restore.commit",
	"action.settings.reset",
	"action.trash.empty",
	"action.activity-log.clear",
]);

export function getActionInteractionPolicy(id: string): ActionInteractionPolicy | null {
	const metadata = getActionVisualMetadata(id);
	if (!metadata) return null;
	const actionId = metadata.id;
	const actionRecord = ACTION_RECORDS.find((record) => record.id === actionId);
	const hasPromptKey = metadata.messageOutcomes.includes("confirm-title");
	const confirmation: ConfirmationRule = HANDLER_CONFIRMATION_GATES.has(actionId)
		? "required-handler-gate"
		: hasPromptKey
			? "prompt-key-declared-no-handler-gate"
			: "not-declared";
	const undo: UndoRule =
		actionId === "action.editor.undo"
			? "editor-undo-control"
			: actionId === "action.operation.undo"
				? "operation-undo-control"
				: actionId === "action.operation.redo"
					? "operation-redo-control"
					: "not-declared";
	const cancel: CancelRule =
		actionId === "action.import.cancel"
			? "active-import-only"
			: actionId === "action.export.cancel"
				? "active-export-only"
				: actionId === "action.backup.cancel"
					? "not-applicable-no-active-backup"
					: "not-applicable";
	const availability: AvailabilityRule =
		actionRecord?.deprecatedAliasOf !== undefined
			? "deprecated-alias-to-canonical"
			: actionId === "action.palette.apply" || actionId === "action.background.apply"
				? "preview-capability"
				: actionId === "action.selection.clear"
					? "selection-required"
					: actionId === "action.import.cancel"
						? "active-import-only"
						: actionId === "action.export.cancel"
							? "active-export-only"
							: actionId === "action.backup.cancel" ||
								  actionId === "action.category.update-metadata" ||
								  actionId === "action.search.history.clear" ||
								  actionId === "action.editor.preview" ||
								  actionId === "action.settings.hotkey.configure"
								? "hidden-not-applicable"
								: "stage-and-handler";
	return {
		availability,
		confirmation,
		undo,
		retry: "not-declared",
		cancel,
		messageKeys: listMessageKeys(actionId),
	};
}
