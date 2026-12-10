import {
	ACTION_RECORDS,
	PERSISTENT_WRITE_ACTION_IDS,
	type ActionId,
	type FeedbackProfileId,
} from "./canonical-registry";
import type { ActionContext } from "./types";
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
export type FeedbackPresentationRule =
	| "inline-error-only"
	| "empty-is-not-error"
	| "state-change-snackbar"
	| "inline-validation-and-save-snackbar"
	| "confirmation-dialog-and-final-report"
	| "single-summary-report"
	| "progress-and-final-report"
	| "preflight-progress-per-object-report"
	| "progress-and-verified-file-result"
	| "comparison-dialog-with-consequences"
	| "plan-preview-confirmation-progress-report"
	| "inline-state-and-conditional-snackbar";
export type FeedbackConfirmationContract =
	| "never"
	| "conditional-on-draft-loss"
	| "required"
	| "conditional-on-risk"
	| "conditional-on-consequence"
	| "required-before-commit"
	| "overwrite-only"
	| "replace-only"
	| "reset-all-only";
export type FeedbackUndoContract =
	| "none"
	| "only-when-state-is-reliable"
	| "only-when-revision-is-current"
	| "only-if-reversible-and-snapshot-available"
	| "per-item-checkpoint"
	| "subject-contract"
	| "remove-generated-file-if-supported"
	| "strategy-checkpoint"
	| "recovery-point"
	| "settings-snapshot";
export type FeedbackRetryContract =
	| "safe-after-read-error"
	| "after-source-reconciliation"
	| "safe-idempotent"
	| "after-revision-reconciliation"
	| "after-operation-reconciliation"
	| "failed-items-only-after-reconciliation"
	| "failed-objects-only-after-reconciliation"
	| "new-operation-after-file-validation"
	| "after-recomparison"
	| "after-journal-or-snapshot-reconciliation"
	| "after-conflict-check";
export type FeedbackCancelContract =
	| "not-applicable"
	| "only-for-long-running-reads"
	| "close-or-navigate"
	| "before-commit"
	| "stop-scheduling-and-finish-current-item-safely"
	| "finish-at-safe-boundary"
	| "before-commit-then-safe-boundary"
	| "remove-temporary-file"
	| "before-commit-or-safe-boundary"
	| "not-required";
export type FeedbackResultOutcome =
	| "opened"
	| "loaded"
	| "changed"
	| "empty"
	| "success"
	| "saved"
	| "partial"
	| "failed"
	| "cancelled"
	| "outcome-unknown"
	| "resolved"
	| "skipped"
	| "restored";
export interface FeedbackProfileContract {
	readonly presentation: FeedbackPresentationRule;
	readonly confirmation: FeedbackConfirmationContract;
	readonly undo: FeedbackUndoContract;
	readonly retry: FeedbackRetryContract;
	readonly cancel: FeedbackCancelContract;
	readonly resultOutcomes: readonly FeedbackResultOutcome[];
}

/** Stage 5 §25.1.2 profile contract; actual controls are audited separately. */
export const FEEDBACK_PROFILE_CONTRACTS: Record<FeedbackProfileId, FeedbackProfileContract> = {
	NAV: {
		presentation: "inline-error-only",
		confirmation: "never",
		undo: "none",
		retry: "safe-after-read-error",
		cancel: "not-applicable",
		resultOutcomes: ["opened", "failed"],
	},
	READ: {
		presentation: "inline-error-only",
		confirmation: "never",
		undo: "none",
		retry: "after-source-reconciliation",
		cancel: "only-for-long-running-reads",
		resultOutcomes: ["loaded", "failed"],
	},
	VIEW: {
		presentation: "empty-is-not-error",
		confirmation: "never",
		undo: "none",
		retry: "safe-idempotent",
		cancel: "close-or-navigate",
		resultOutcomes: ["changed", "empty", "failed"],
	},
	TOGGLE: {
		presentation: "state-change-snackbar",
		confirmation: "never",
		undo: "only-when-state-is-reliable",
		retry: "safe-idempotent",
		cancel: "not-applicable",
		resultOutcomes: ["success", "failed"],
	},
	EDIT: {
		presentation: "inline-validation-and-save-snackbar",
		confirmation: "conditional-on-draft-loss",
		undo: "only-when-revision-is-current",
		retry: "after-revision-reconciliation",
		cancel: "before-commit",
		resultOutcomes: ["saved", "failed", "outcome-unknown"],
	},
	DESTRUCTIVE: {
		presentation: "confirmation-dialog-and-final-report",
		confirmation: "required",
		undo: "only-if-reversible-and-snapshot-available",
		retry: "after-operation-reconciliation",
		cancel: "before-commit",
		resultOutcomes: ["success", "partial", "failed", "cancelled", "outcome-unknown"],
	},
	BULK: {
		presentation: "single-summary-report",
		confirmation: "conditional-on-risk",
		undo: "per-item-checkpoint",
		retry: "failed-items-only-after-reconciliation",
		cancel: "stop-scheduling-and-finish-current-item-safely",
		resultOutcomes: ["success", "partial", "failed", "cancelled", "outcome-unknown"],
	},
	LONG: {
		presentation: "progress-and-final-report",
		confirmation: "conditional-on-consequence",
		undo: "subject-contract",
		retry: "after-operation-reconciliation",
		cancel: "finish-at-safe-boundary",
		resultOutcomes: ["success", "partial", "failed", "cancelled", "outcome-unknown"],
	},
	IMPORT: {
		presentation: "preflight-progress-per-object-report",
		confirmation: "required-before-commit",
		undo: "per-item-checkpoint",
		retry: "failed-objects-only-after-reconciliation",
		cancel: "before-commit-then-safe-boundary",
		resultOutcomes: ["success", "partial", "failed", "cancelled", "outcome-unknown"],
	},
	EXPORT: {
		presentation: "progress-and-verified-file-result",
		confirmation: "overwrite-only",
		undo: "remove-generated-file-if-supported",
		retry: "new-operation-after-file-validation",
		cancel: "remove-temporary-file",
		resultOutcomes: ["success", "failed", "cancelled"],
	},
	CONFLICT: {
		presentation: "comparison-dialog-with-consequences",
		confirmation: "replace-only",
		undo: "strategy-checkpoint",
		retry: "after-recomparison",
		cancel: "before-commit",
		resultOutcomes: ["resolved", "skipped", "failed", "outcome-unknown"],
	},
	RESTORE: {
		presentation: "plan-preview-confirmation-progress-report",
		confirmation: "required",
		undo: "recovery-point",
		retry: "after-journal-or-snapshot-reconciliation",
		cancel: "before-commit-or-safe-boundary",
		resultOutcomes: ["restored", "failed", "cancelled", "outcome-unknown"],
	},
	SETTINGS: {
		presentation: "inline-state-and-conditional-snackbar",
		confirmation: "reset-all-only",
		undo: "settings-snapshot",
		retry: "after-conflict-check",
		cancel: "not-required",
		resultOutcomes: ["changed", "failed"],
	},
};

export type AvailabilityRule =
	| "stage-and-handler"
	| "preview-capability"
	| "selection-required"
	| "active-import-only"
	| "active-export-only"
	| "hidden-not-applicable"
	| "deprecated-alias-to-canonical"
	| "stage-gated"
	| "durable-storage-required";

export interface ActionInteractionPolicy {
	readonly availability: AvailabilityRule;
	readonly confirmation: ConfirmationRule;
	readonly undo: UndoRule;
	readonly retry: RetryRule;
	readonly cancel: CancelRule;
	readonly messageKeys: readonly string[];
	readonly feedbackProfile: FeedbackProfileId;
	readonly profileContract: FeedbackProfileContract;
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
	"action.trash.delete-permanently",
	"action.object.version.restore",
	"action.activity-log.clear",
]);

export function getActionInteractionPolicy(
	id: string,
	context?: ActionContext,
): ActionInteractionPolicy | null {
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
	const availabilityBase: AvailabilityRule =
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
	const stageGated =
		context !== undefined &&
		actionRecord !== undefined &&
		actionRecord.minStage > context.stageCeiling;
	const durableStorageUnavailable =
		context?.hasDurableStorage === false &&
		PERSISTENT_WRITE_ACTION_IDS.has(actionId) &&
		!(actionId === "action.object.create" && context.stageCeiling === 6);
	const availability: AvailabilityRule =
		availabilityBase !== "stage-and-handler"
			? availabilityBase
			: stageGated
				? "stage-gated"
				: durableStorageUnavailable
					? "durable-storage-required"
					: "stage-and-handler";
	const feedbackProfile = actionRecord?.feedbackProfile ?? metadata.feedbackProfile;
	return {
		availability,
		confirmation,
		undo,
		retry: "not-declared",
		cancel,
		messageKeys: listMessageKeys(actionId),
		feedbackProfile,
		profileContract: FEEDBACK_PROFILE_CONTRACTS[feedbackProfile],
	};
}
