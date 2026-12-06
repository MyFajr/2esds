import type { LibraryKind } from "../navigation/types";

export type SelectionMode = "explicit" | "query-all";

export interface QueryScope {
	readonly queryText: string;
	readonly queryRevision: number;
	readonly categoryId: string | null;
}

export interface BulkItemResult {
	readonly id: string;
	readonly status: "succeeded" | "unchanged" | "skipped" | "failed" | "cancelled";
	readonly reason?: string;
}

export interface OperationReport {
	readonly operationId: string;
	readonly actionId: string;
	readonly libraryKind: LibraryKind;
	readonly attempted: number;
	readonly succeeded: number;
	readonly unchanged: number;
	readonly skipped: number;
	readonly failed: number;
	readonly cancelled: number;
	readonly items: readonly BulkItemResult[];
	readonly outcomeUnknown: boolean;
}
