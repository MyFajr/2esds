/**
 * Isolated search debounce scheduler for the catalog view.
 * Production uses real timers via createTimeoutScheduler; tests inject a manual
 * scheduler for deterministic timing. No polling, no intervals.
 */
export interface DebounceScheduler {
	setTimeout(callback: () => void, delayMs: number): unknown;
	clearTimeout(handle: unknown): void;
}

const fallbackSetTimeout = setTimeout;
const fallbackClearTimeout = clearTimeout;

export function createTimeoutScheduler(): DebounceScheduler {
	return {
		setTimeout: (callback, delayMs) =>
			typeof window === "undefined"
				? fallbackSetTimeout(callback, delayMs)
				: window.setTimeout(callback, delayMs),
		clearTimeout: (handle) => {
			if (typeof window === "undefined") {
				fallbackClearTimeout(handle as ReturnType<typeof fallbackSetTimeout>);
				return;
			}
			window.clearTimeout(handle as number);
		},
	};
}

/** Debounce window within the 180-250ms UX guidance; fixed, not tunable at runtime. */
export const SEARCH_DEBOUNCE_MS = 200;

export class SearchDebounceController {
	private readonly scheduler: DebounceScheduler;
	private readonly delayMs: number;
	private pendingHandle: unknown = null;
	private pendingValue: string | null = null;
	private token = 0;

	constructor(scheduler: DebounceScheduler, delayMs: number = SEARCH_DEBOUNCE_MS) {
		this.scheduler = scheduler;
		this.delayMs = delayMs;
	}

	/**
	 * Schedules a committed search value. Clearing (whitespace-only value) applies
	 * immediately without waiting for the debounce window. Each new input supersedes
	 * the previously scheduled application, so only the latest value ever lands.
	 */
	schedule(value: string, apply: (value: string) => void): void {
		this.cancel();
		if (value.trim() === "") {
			apply(value);
			return;
		}
		const tokenAtSchedule = ++this.token;
		this.pendingValue = value;
		this.pendingHandle = this.scheduler.setTimeout(() => {
			if (this.pendingHandle === null || tokenAtSchedule !== this.token) return;
			this.cancel();
			apply(value);
		}, this.delayMs);
	}

	/** Drops any pending scheduled application (new input, category/kind change, close). */
	cancel(): void {
		if (this.pendingHandle !== null) {
			this.scheduler.clearTimeout(this.pendingHandle);
			this.pendingHandle = null;
		}
		this.pendingValue = null;
		this.token += 1;
	}

	hasPending(): boolean {
		return this.pendingHandle !== null;
	}
}
