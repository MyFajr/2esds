export type JournalPhase = "started" | "committed" | "rolled_back" | "failed";

export interface JournalProgress {
	readonly total: number;
	readonly completed: number;
	readonly failed: number;
	readonly skipped: number;
	readonly lastRecordKey: string;
}

export interface JournalEntry {
	readonly id: string;
	readonly operation: string;
	readonly phase: JournalPhase;
	readonly at: number;
	readonly detail: string;
	readonly progress?: JournalProgress;
}

/** In-process durable intent log for recovery-aware Stage 7 operations. */
export class OperationJournal {
	private entries: JournalEntry[] = [];
	private seq = 0;

	start(operation: string, detail = ""): JournalEntry {
		const entry: JournalEntry = {
			id: `j-${++this.seq}`,
			operation,
			phase: "started",
			at: Date.now(),
			detail,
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
			progress: { ...progress },
			detail: `${progress.completed}/${progress.total} committed; ${progress.failed} failed; ${progress.skipped} skipped; last=${progress.lastRecordKey}`,
			at: Date.now(),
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
		this.entries = [...entries].slice(0, 100);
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
