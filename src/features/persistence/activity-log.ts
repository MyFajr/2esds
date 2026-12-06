export interface ActivityLogEntry {
	readonly id: string;
	readonly at: number;
	readonly actionId: string;
	readonly code: string;
	readonly message: string;
	readonly ok: boolean;
}

/** Bounded diagnostics log — not a full payload history. */
export class ActivityLog {
	private entries: ActivityLogEntry[] = [];
	private seq = 0;
	constructor(private readonly capacity = 100) {}

	append(input: Omit<ActivityLogEntry, "id" | "at"> & { at?: number }): ActivityLogEntry {
		const entry: ActivityLogEntry = {
			id: `act-${++this.seq}`,
			at: input.at ?? Date.now(),
			actionId: input.actionId,
			code: input.code,
			message: input.message,
			ok: input.ok,
		};
		this.entries.unshift(entry);
		if (this.entries.length > this.capacity) {
			this.entries = this.entries.slice(0, this.capacity);
		}
		return entry;
	}

	list(): readonly ActivityLogEntry[] {
		return [...this.entries];
	}

	clear(): void {
		this.entries = [];
	}
}
