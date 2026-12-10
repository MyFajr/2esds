/**
 * Coalesces repeated identical failure feedback into one running summary.
 *
 * The UX spec forbids a single repeating failure from surfacing as dozens of
 * identical messages; events with the same tone+message inside the window are
 * merged into one summary line with a repeat counter. Success/neutral tones
 * are always surfaced verbatim. The clock is injectable for tests.
 */
const DEFAULT_WINDOW_MS = 60000;

export interface CoalescedFeedback {
	readonly message: string;
	readonly count: number;
}

export class FeedbackCoalescer {
	private last: { tone: string; message: string } | null = null;
	private count = 0;
	private windowStart = 0;

	constructor(
		private readonly windowMs: number = DEFAULT_WINDOW_MS,
		private readonly now: () => number = Date.now,
	) {}

	/**
	 * Records one feedback event. Failure tones (warning) are coalesced inside
	 * the window; other tones pass through untouched and reset the summary.
	 */
	record(tone: string, message: string): CoalescedFeedback {
		const at = this.now();
		const failing = tone === "warning" || tone === "error";
		if (!failing) {
			this.last = null;
			this.count = 0;
			return { message, count: 1 };
		}
		if (
			this.last !== null &&
			this.last.tone === tone &&
			this.last.message === message &&
			at - this.windowStart < this.windowMs
		) {
			this.count += 1;
			return { message: `${message} (×${this.count})`, count: this.count };
		}
		this.last = { tone, message };
		this.count = 1;
		this.windowStart = at;
		return { message, count: 1 };
	}
}
