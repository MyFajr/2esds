import { describe, expect, it } from "vitest";
import {
	createTimeoutScheduler,
	SEARCH_DEBOUNCE_MS,
	SearchDebounceController,
	type DebounceScheduler,
} from "../../src/features/navigation/search-debounce";
import { createUiRuntime, findById, type UiRuntime } from "../helpers/ui-harness";

class ManualDebounceScheduler implements DebounceScheduler {
	private now = 0;
	private scheduled: Array<{ handle: object; runAt: number; callback: () => void }> = [];

	setTimeout(callback: () => void, delayMs: number): unknown {
		const handle: object = {};
		this.scheduled.push({ handle, runAt: this.now + delayMs, callback });
		return handle;
	}

	clearTimeout(handle: unknown): void {
		this.scheduled = this.scheduled.filter((entry) => entry.handle !== handle);
	}

	/** Runs every callback that is due after advancing the fake clock. */
	advance(deltaMs: number): void {
		this.now += deltaMs;
		const due = this.scheduled.filter((entry) => entry.runAt <= this.now);
		this.scheduled = this.scheduled.filter((entry) => entry.runAt > this.now);
		for (const entry of due) entry.callback();
	}

	get pendingCount(): number {
		return this.scheduled.length;
	}
}

function typeIntoSearch(ui: UiRuntime, value: string): void {
	const input = findById(ui.root, "esds-search-palette");
	expect(input).not.toBeNull();
	input!.value = value;
	input!.dispatch("input");
}

function flushMicrotasks(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("SearchDebounceController (unit, deterministic scheduler)", () => {
	it("collapses a burst of rapid inputs into a single final application", () => {
		const scheduler = new ManualDebounceScheduler();
		const applied: string[] = [];
		const controller = new SearchDebounceController(scheduler, SEARCH_DEBOUNCE_MS);
		for (const value of ["p", "pa", "pal", "pale", "palette"]) {
			controller.schedule(value, (committed) => applied.push(committed));
		}
		expect(scheduler.pendingCount).toBe(1);
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		expect(applied).toEqual(["palette"]);
	});

	it("applies clearing immediately without waiting for the debounce window", () => {
		const scheduler = new ManualDebounceScheduler();
		const applied: string[] = [];
		const controller = new SearchDebounceController(scheduler, SEARCH_DEBOUNCE_MS);
		controller.schedule("query", (committed) => applied.push(committed));
		controller.schedule("", (committed) => applied.push(committed));
		expect(applied).toEqual([""]);
		expect(scheduler.pendingCount).toBe(0);
	});

	it("ignores a late firing of a superseded timer (latest request wins)", () => {
		const scheduler = new ManualDebounceScheduler();
		const applied: string[] = [];
		const controller = new SearchDebounceController(scheduler, SEARCH_DEBOUNCE_MS);
		controller.schedule("old", (committed) => applied.push(committed));
		const staleTimer = scheduler["scheduled"][0]!;
		controller.schedule("new", (committed) => applied.push(committed));
		staleTimer.callback();
		expect(applied).toEqual([]);
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		expect(applied).toEqual(["new"]);
	});

	it("drops pending work when cancelled", () => {
		const scheduler = new ManualDebounceScheduler();
		const applied: string[] = [];
		const controller = new SearchDebounceController(scheduler, SEARCH_DEBOUNCE_MS);
		controller.schedule("pending", (committed) => applied.push(committed));
		controller.cancel();
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		expect(applied).toEqual([]);
	});
});

describe("Catalog search debounce through the production render path", () => {
	it("issues one committed query for a burst of keystrokes and no repository call before the window elapses", async () => {
		const scheduler = new ManualDebounceScheduler();
		const ui = createUiRuntime({ searchDebounceScheduler: scheduler });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		let queryCalls = 0;
		const originalQuery = ui.catalogs.queryWithCursor.bind(ui.catalogs);
		ui.catalogs.queryWithCursor = (
			input: Parameters<UiRuntime["catalogs"]["queryWithCursor"]>[0],
		) => {
			queryCalls += 1;
			return originalQuery(input);
		};
		queryCalls = 0;

		let setQueryCalls = 0;
		const originalSetQuery = ui.nav.setQuery.bind(ui.nav);
		ui.nav.setQuery = (value: string) => {
			setQueryCalls += 1;
			originalSetQuery(value);
		};

		for (const value of ["p", "pa", "pal", "pale"]) {
			typeIntoSearch(ui, value);
		}
		expect(queryCalls).toBe(0);
		expect(setQueryCalls).toBe(0);

		scheduler.advance(SEARCH_DEBOUNCE_MS);
		await flushMicrotasks();
		expect(setQueryCalls).toBe(1);
		expect(queryCalls).toBeGreaterThan(0);
		expect(ui.nav.getState().queryText).toBe("pale");
	});

	it("restores the full list immediately when the field is cleared", async () => {
		const scheduler = new ManualDebounceScheduler();
		const ui = createUiRuntime({ searchDebounceScheduler: scheduler });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		typeIntoSearch(ui, "Palette 1");
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		await flushMicrotasks();
		expect(ui.nav.getState().queryText).toBe("Palette 1");

		typeIntoSearch(ui, "");
		await flushMicrotasks();
		expect(scheduler.pendingCount).toBe(0);
		expect(ui.nav.getState().queryText).toBe("");
		expect(ui.nav.getState().pageIndex).toBe(0);
	});

	it("cancels the pending search when the category changes", async () => {
		const scheduler = new ManualDebounceScheduler();
		const ui = createUiRuntime({ searchDebounceScheduler: scheduler });
		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "grammar" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		typeIntoSearch(ui, "stale-query");
		expect(scheduler.pendingCount).toBe(1);

		ui.nav.navigate("palette-library", { libraryKind: "palette", categoryId: "vocab" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		await flushMicrotasks();
		expect(ui.nav.getState().queryText).toBe("");
		expect(ui.nav.getState().categoryId).toBe("vocab");
	});

	it("clears pending timers when the view is disposed", async () => {
		const scheduler = new ManualDebounceScheduler();
		const ui = createUiRuntime({ searchDebounceScheduler: scheduler });
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		typeIntoSearch(ui, "unfinished");
		expect(scheduler.pendingCount).toBe(1);
		ui.owner.dispose();
		expect(scheduler.pendingCount).toBe(0);
		scheduler.advance(SEARCH_DEBOUNCE_MS);
		await flushMicrotasks();
		expect(ui.nav.getState().queryText).toBe("");
	});

	it("keeps production default on real timers", () => {
		const controller = new SearchDebounceController(
			createTimeoutScheduler(),
			SEARCH_DEBOUNCE_MS,
		);
		const applied: string[] = [];
		controller.schedule("real", (value) => applied.push(value));
		expect(applied).toEqual([]);
	});
});
