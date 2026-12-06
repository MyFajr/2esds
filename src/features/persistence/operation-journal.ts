import type { ImportConflictResolutions, LibrarySnapshot } from "./library-repository";

export type JournalPhase = "started" | "committed" | "rolled_back" | "failed";
export type JournalRecordStatus = "committed" | "failed" | "skipped";

export interface JournalRecordProgress {
	readonly key: string;
	readonly status: JournalRecordStatus;
	readonly at: number;
}

export interface JournalProgress {
	readonly total: number;
	readonly completed: number;
	readonly failed: number;
	readonly skipped: number;
	readonly lastRecordKey: string;
	readonly records?: readonly JournalRecordProgress[];
}

export interface ImportOperationIntent {
	readonly mode: "merge" | "replace";
	readonly snapshot: LibrarySnapshot;
	readonly resolutions: ImportConflictResolutions;
	readonly selectedKeys: readonly string[];
	readonly categoryDestinations: Readonly<Record<string, string | null>>;
}

export interface JournalEntry {
	readonly id: string;
	readonly operation: string;
	readonly phase: JournalPhase;
	readonly at: number;
	readonly detail: string;
	readonly progress?: JournalProgress;
	readonly importIntent?: ImportOperationIntent;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** Runtime guard for untrusted journal data loaded from plugin storage. */
export function isJournalEntry(value: unknown): value is JournalEntry {
	if (
		!isObject(value) ||
		typeof value.id !== "string" ||
		value.id.length === 0 ||
		typeof value.operation !== "string" ||
		value.operation.length === 0 ||
		!["started", "committed", "rolled_back", "failed"].includes(String(value.phase)) ||
		!isNonNegativeInteger(value.at) ||
		typeof value.detail !== "string"
	)
		return false;
	if (value.progress !== undefined) {
		if (!isObject(value.progress)) return false;
		const progress = value.progress;
		if (
			!isNonNegativeInteger(progress.total) ||
			!isNonNegativeInteger(progress.completed) ||
			!isNonNegativeInteger(progress.failed) ||
			!isNonNegativeInteger(progress.skipped) ||
			typeof progress.lastRecordKey !== "string"
		)
			return false;
		if (
			progress.records !== undefined &&
			(!Array.isArray(progress.records) ||
				!progress.records.every(
					(record) =>
						isObject(record) &&
						typeof record.key === "string" &&
						["committed", "failed", "skipped"].includes(String(record.status)) &&
						isNonNegativeInteger(record.at),
				))
		)
			return false;
	}
	if (value.importIntent !== undefined) {
		if (!isObject(value.importIntent)) return false;
		const intent = value.importIntent;
		if (
			!["merge", "replace"].includes(String(intent.mode)) ||
			!isObject(intent.snapshot) ||
			!isNonNegativeInteger(intent.snapshot.schemaVersion) ||
			!Array.isArray(intent.snapshot.records) ||
			!Array.isArray(intent.snapshot.recents) ||
			!isObject(intent.resolutions) ||
			!Object.values(intent.resolutions).every((action) =>
				["skip", "replace", "duplicate"].includes(String(action)),
			) ||
			!Array.isArray(intent.selectedKeys) ||
			!intent.selectedKeys.every((key) => typeof key === "string") ||
			!isObject(intent.categoryDestinations) ||
			!Object.values(intent.categoryDestinations).every(
				(id) => id === null || typeof id === "string",
			)
		)
			return false;
	}
	return true;
}

/** In-process durable intent log for recovery-aware Stage 7 operations. */
export class OperationJournal {
	private entries: JournalEntry[] = [];
	private seq = 0;

	start(operation: string, detail = "", importIntent?: ImportOperationIntent): JournalEntry {
		const entry: JournalEntry = {
			id: `j-${++this.seq}`,
			operation,
			phase: "started",
			at: Date.now(),
			detail,
			...(importIntent ? { importIntent } : {}),
		};
		this.entries.unshift(entry);
		return entry;
	}

	complete(id: string, phase: Exclude<JournalPhase, "started">, detail = ""): void {
		const idx = this.entries.findIndex((entry) => entry.id === id);
		if (idx < 0) return;
		const prev = this.entries[idx]!;
		this.entries[idx] = { ...prev, phase, detail: detail || prev.detail, at: Date.now() };
	}

	updateProgress(id: string, progress: JournalProgress): void {
		const index = this.entries.findIndex((entry) => entry.id === id);
		if (index < 0) return;
		const previous = this.entries[index]!;
		this.entries[index] = {
			...previous,
			progress: {
				...progress,
				...(previous.progress?.records ? { records: previous.progress.records } : {}),
			},
			detail: `${progress.completed}/${progress.total} committed; ${progress.failed} failed; ${progress.skipped} skipped; last=${progress.lastRecordKey}`,
			at: Date.now(),
		};
	}

	updateRecord(id: string, result: Pick<JournalRecordProgress, "key" | "status">): void {
		const index = this.entries.findIndex((entry) => entry.id === id);
		if (index < 0) return;
		const previous = this.entries[index]!;
		const records = [...(previous.progress?.records ?? [])];
		const record: JournalRecordProgress = { ...result, at: Date.now() };
		const existingIndex = records.findIndex((item) => item.key === result.key);
		if (existingIndex >= 0) records[existingIndex] = record;
		else records.push(record);
		if (records.length > 10_000) records.splice(0, records.length - 10_000);
		const progress = previous.progress
			? { ...previous.progress, records }
			: {
					total: records.length,
					completed: 0,
					failed: 0,
					skipped: 0,
					lastRecordKey: result.key,
					records,
				};
		this.entries[index] = { ...previous, progress, at: Date.now() };
	}

	/** Most recent rolled-back import that can be explicitly resumed. */
	latestResumableImport(): JournalEntry | null {
		return (
			this.entries.find(
				(entry) => entry.phase === "rolled_back" && entry.importIntent !== undefined,
			) ?? null
		);
	}

	clearImportIntent(id: string): void {
		const index = this.entries.findIndex((entry) => entry.id === id);
		if (index < 0) return;
		const previous = this.entries[index]!;
		this.entries[index] = {
			id: previous.id,
			operation: previous.operation,
			phase: previous.phase,
			at: previous.at,
			detail: previous.detail,
			...(previous.progress ? { progress: previous.progress } : {}),
		};
	}

	/** Incomplete operations that must not be blindly retried. */
	incomplete(): readonly JournalEntry[] {
		return this.entries.filter((entry) => entry.phase === "started");
	}

	list(): readonly JournalEntry[] {
		return [...this.entries];
	}

	hydrate(entries: readonly JournalEntry[]): void {
		this.entries = entries.filter(isJournalEntry).slice(0, 100);
		const maxSeq = this.entries.reduce((max, entry) => {
			const n = Number(entry.id.replace(/^j-/, ""));
			return Number.isFinite(n) ? Math.max(max, n) : max;
		}, 0);
		this.seq = maxSeq;
	}

	/** On restart, incomplete intents must not be blindly retried. */
	failIncomplete(detail = "interrupted"): number {
		let count = 0;
		this.entries = this.entries.map((entry) => {
			if (entry.phase !== "started") return entry;
			count += 1;
			return { ...entry, phase: "failed" as const, detail, at: Date.now() };
		});
		return count;
	}
}
