import type { ActionId, FeedbackProfileId } from "./canonical-registry";

export type { ActionId, FeedbackProfileId };

export type FeedbackTone = "neutral" | "success" | "warning" | "danger";

export interface ActionFeedback {
	readonly tone: FeedbackTone;
	readonly message: string;
	readonly urgent?: boolean;
	readonly profile?: FeedbackProfileId;
}

export interface ActionContext {
	readonly hasPaletteSelection: boolean;
	readonly hasBackgroundSelection: boolean;
	readonly canApplyPreview: boolean;
	/** Present only while a cancellable import/export operation is active. */
	readonly activeImport?: boolean;
	readonly activeExport?: boolean;
	/** Highest stage features currently enabled in this build. */
	readonly stageCeiling: 6 | 7;
	/** True only after the library has loaded and its durable persistence host is healthy. */
	readonly hasDurableStorage?: boolean;
	/** Explicit, typed-at-the-boundary action arguments; handlers must validate each field. */
	readonly input?: Readonly<Record<string, unknown>>;
}

export type ActionAvailability = "hidden" | "disabled" | "enabled" | "loading";
