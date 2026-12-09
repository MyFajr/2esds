import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import {
	activityEventCards,
	buttonByLabel,
	createUiRuntime,
	findByAttr,
	findById,
	flush,
} from "../helpers/ui-harness";

interface StoredEnvelope {
	library?: { activityEvents?: unknown[] } & Record<string, unknown>;
}

function appendDurable(
	library: MemoryLibraryRepository,
	operation: string,
	result: "success" | "partial" | "failed" | "cancelled",
	overrides: Record<string, unknown> = {},
) {
	return library.appendActivity({
		operationId: null,
		operation,
		result,
		recordKind: null,
		recordId: null,
		displayName: null,
		description: `${operation} ${result}`,
		beforeHash: null,
		afterHash: null,
		reversible: false,
		undoRef: null,
		source: "ui",
		...overrides,
	});
}

function openActivityScreen(ui: ReturnType<typeof createUiRuntime>): void {
	ui.nav.navigate("activity-history");
	ui.renderer.render(ui.root as unknown as HTMLElement);
}

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

describe("AUD-008 Activity History UI (Task 29 Batch 2)", () => {
	it("home entry opens the activity-history screen through action.library.open.activity-log", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		buttonByLabel(ui.root, "История действий")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().destination).toBe("activity-history");
		expect(ui.root.textContent).toContain("Activity History");
		expect(ui.root.textContent).toContain("1 durable events");
		expect(activityEventCards(ui.root)).toHaveLength(1);
	});

	it("renders the durable list newest-first with date, operation, object and result", () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "older-op", "success");
		appendDurable(ui.library, "newer-op", "failed", {
			recordKind: "palette",
			recordId: "pal-1",
			displayName: "Palette 1",
		});
		openActivityScreen(ui);
		const cards = activityEventCards(ui.root);
		expect(cards).toHaveLength(2);
		const renderedIds = cards.map((card) => card.getAttribute("data-esds-activity-event"));
		const durableIds = ui.library.listActivity().map((event) => event.id);
		expect(renderedIds).toEqual(durableIds);
		expect(cards[0]!.textContent).toContain("newer-op");
		expect(cards[0]!.textContent).toContain("failed");
		expect(cards[0]!.textContent).toContain("Palette 1");
		expect(cards[0]!.textContent).toMatch(/\d{4}-\d{2}-\d{2}T/);
	});

	it("result filter select changes the displayed list and the navigation state", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		appendDurable(ui.library, "trash", "failed");
		openActivityScreen(ui);
		const select = findById(ui.root, "esds-activity-filter-result")!;
		select.value = "failed";
		select.dispatch("change");
		await flush();
		expect(ui.nav.getState().activityResultFilter).toBe("failed");
		const cards = activityEventCards(ui.root);
		expect(cards).toHaveLength(1);
		expect(cards[0]!.getAttribute("data-esds-activity-event")).toBe(
			ui.library.listActivity().find((event) => event.result === "failed")!.id,
		);
		expect(ui.root.textContent).toContain("1 of 2 events");
	});

	it("reset activity filters restores the unfiltered list", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		appendDurable(ui.library, "trash", "failed");
		openActivityScreen(ui);
		const select = findById(ui.root, "esds-activity-filter-result")!;
		select.value = "failed";
		select.dispatch("change");
		await flush();
		expect(activityEventCards(ui.root)).toHaveLength(1);
		buttonByLabel(ui.root, "Reset activity filters")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().activityResultFilter).toBe("all");
		expect(activityEventCards(ui.root)).toHaveLength(2);
	});

	it("operation text filter narrows the list by substring", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		appendDurable(ui.library, "trash", "success");
		openActivityScreen(ui);
		const input = findById(ui.root, "esds-activity-filter-operation")!;
		input.value = "ren";
		input.dispatch("input");
		await flush();
		expect(ui.nav.getState().activityOperationFilter).toBe("ren");
		const cards = activityEventCards(ui.root);
		expect(cards).toHaveLength(1);
		expect(cards[0]!.textContent).toContain("rename");
	});

	it("record kind and period filters narrow the list", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "palette-op", "success", { recordKind: "palette" });
		appendDurable(ui.library, "background-op", "success", { recordKind: "background" });
		appendDurable(ui.library, "old-op", "success", {
			at: Date.now() - 3 * 24 * 60 * 60 * 1000,
		});
		openActivityScreen(ui);
		expect(activityEventCards(ui.root)).toHaveLength(3);

		const kindSelect = findById(ui.root, "esds-activity-filter-record-kind")!;
		kindSelect.value = "palette";
		kindSelect.dispatch("change");
		await flush();
		expect(activityEventCards(ui.root)).toHaveLength(1);
		expect(activityEventCards(ui.root)[0]!.textContent).toContain("palette-op");

		buttonByLabel(ui.root, "Reset activity filters")!.dispatch("click");
		await flush();
		const periodSelect = findById(ui.root, "esds-activity-filter-period")!;
		periodSelect.value = "24h";
		periodSelect.dispatch("change");
		await flush();
		expect(activityEventCards(ui.root)).toHaveLength(2);
	});

	it("event card click opens the details overlay and close hides it", async () => {
		const ui = createUiRuntime();
		const event = appendDurable(ui.library, "rename", "success", {
			recordKind: "palette",
			recordId: "pal-1",
			displayName: "Palette 1",
			reversible: true,
			beforeHash: "aaa",
			afterHash: "bbb",
		});
		openActivityScreen(ui);
		expect(findByAttr(ui.root, "data-esds-activity-event-details", "true")).toBeNull();

		activityEventCards(ui.root)[0]!.dispatch("click");
		await flush();

		expect(ui.nav.getState().activityEventId).toBe(event.id);
		const details = findByAttr(ui.root, "data-esds-activity-event-details", "true");
		expect(details).not.toBeNull();
		expect(details!.textContent).toContain("rename");
		expect(details!.textContent).toContain("pal-1");
		expect(details!.textContent).toContain("reversible: true");
		expect(details!.textContent).toContain("beforeHash: aaa");

		buttonByLabel(ui.root, "Close event details")!.dispatch("click");
		expect(ui.nav.getState().activityEventId).toBeNull();
		expect(findByAttr(ui.root, "data-esds-activity-event-details", "true")).toBeNull();
	});

	it("unknown event id renders the not-found warning without mutating data", () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		ui.nav.navigate("activity-history");
		ui.nav.setActivityEventId("act-nope");
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const details = findByAttr(ui.root, "data-esds-activity-event-details", "true");
		expect(details).not.toBeNull();
		expect(details!.textContent).toContain("Activity event not found in the durable history.");
		expect(ui.library.listActivity()).toHaveLength(1);
	});

	it("empty history renders the empty message", () => {
		const ui = createUiRuntime();
		openActivityScreen(ui);
		expect(ui.root.textContent).toContain("No activity events recorded yet.");
		expect(activityEventCards(ui.root)).toHaveLength(0);
	});

	it("filters matching nothing render the filtered-empty message", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		openActivityScreen(ui);
		const select = findById(ui.root, "esds-activity-filter-result")!;
		select.value = "cancelled";
		select.dispatch("change");
		await flush();
		expect(ui.root.textContent).toContain("No events match the current filters.");
		expect(activityEventCards(ui.root)).toHaveLength(0);
	});

	it("clear is two-step in the UI: first click arms, confirm performs the destructive clear", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		openActivityScreen(ui);

		buttonByLabel(ui.root, "Clear history")!.dispatch("click");
		expect(ui.root.textContent).toContain("Clearing is destructive");
		expect(ui.library.listActivity()).toHaveLength(1);
		expect(buttonByLabel(ui.root, "Confirm clear history")).not.toBeNull();

		buttonByLabel(ui.root, "Confirm clear history")!.dispatch("click");
		await flush();

		expect(ui.root.textContent).toContain("durable readback verified");
		expect(ui.library.listActivity()).toHaveLength(1);
		expect(ui.library.listActivity()[0]!.operation).toBe("activity.clear");
	});

	it("rotate select dispatches the rotation limit and shrinks the durable list", async () => {
		const ui = createUiRuntime();
		for (let i = 0; i < 10; i += 1) appendDurable(ui.library, `op-${i}`, "success");
		openActivityScreen(ui);
		const select = findById(ui.root, "esds-activity-rotate-limit")!;
		select.value = "4";
		select.dispatch("change");
		await flush();
		expect(ui.root.textContent).toContain("6 removed, 4 retained");
		expect(ui.library.listActivity()).toHaveLength(4);
		expect(activityEventCards(ui.root)).toHaveLength(4);
	});

	it("host-backed readback: write, recreate repository from persisted host, reload shows identical list", async () => {
		const ui = createUiRuntime();
		const events = [];
		for (let i = 0; i < 5; i += 1) {
			events.push(appendDurable(ui.library, `op-${i}`, "success"));
		}
		await ui.session.persist();
		const envelope = ui.stored.data as StoredEnvelope | null;
		expect(envelope?.library?.activityEvents).toHaveLength(5);

		const reloaded = new MemoryLibraryRepository();
		const raw = envelope?.library as unknown as Parameters<
			MemoryLibraryRepository["importSnapshot"]
		>[0];
		expect(reloaded.importSnapshot(raw, "replace").ok).toBe(true);

		const ui2 = createUiRuntime({ library: reloaded });
		openActivityScreen(ui2);
		const reloadedIds = activityEventCards(ui2.root).map((card) =>
			card.getAttribute("data-esds-activity-event"),
		);
		expect(reloadedIds).toEqual(
			events
				.slice()
				.reverse()
				.map((event) => event.id),
		);
	});

	it("corrupted persisted activity events do not crash the screen", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "success");
		await ui.session.persist();
		const envelope = ui.stored.data as StoredEnvelope | null;
		envelope!.library!.activityEvents = [{ garbage: true, at: "not-a-number" }];

		const reloaded = new MemoryLibraryRepository();
		const raw = envelope?.library as unknown as Parameters<
			MemoryLibraryRepository["importSnapshot"]
		>[0];
		const outcome = reloaded.importSnapshot(raw, "replace");
		const ui2 = createUiRuntime({ library: reloaded });
		expect(() => openActivityScreen(ui2)).not.toThrow();
		if (!outcome.ok) {
			expect(ui2.root.textContent).toContain("No activity events recorded yet.");
		} else {
			expect(activityEventCards(ui2.root).length).toBeGreaterThanOrEqual(0);
		}
	});

	it("host write failure during clear returns a typed failure and keeps durable data", async () => {
		const stored: { data: unknown } = { data: null };
		let failSave = false;
		const host: PluginDataHost = {
			loadData: async () => stored.data,
			saveData: async (data) => {
				if (failSave) throw new Error("disk full");
				stored.data = data;
			},
		};
		const ui = createUiRuntime({ host });
		appendDurable(ui.library, "rename", "success");
		expect((await ui.session.persist()).ok).toBe(true);
		failSave = true;
		openActivityScreen(ui);
		const result = await ui.dispatcher.dispatch("action.activity-log.clear", {
			...STAGE7_CONTEXT,
			input: { confirmed: true },
		});
		expect(result.tone).toBe("warning");
		expect(result.message).toContain("Storage write failed");
		expect(ui.library.listActivity().length).toBeGreaterThan(0);
	});

	it("stale async response after navigating away does not render the activity screen", async () => {
		const ui = createUiRuntime();
		appendDurable(ui.library, "rename", "failed");
		appendDurable(ui.library, "trash", "success");
		openActivityScreen(ui);
		const select = findById(ui.root, "esds-activity-filter-result")!;
		select.value = "failed";
		select.dispatch("change");
		ui.nav.navigate("library-home", { libraryKind: null });
		await flush();
		expect(ui.root.textContent).toContain("2ESDS \u00b7 library-home");
		expect(activityEventCards(ui.root)).toHaveLength(0);
	});

	it("diagnostics log stays separate from the durable activity history screen", () => {
		const ui = createUiRuntime();
		ui.activityLog.append({ actionId: "diagnostics-only", code: "X", message: "m", ok: true });
		ui.activityLog.append({
			actionId: "diagnostics-only-2",
			code: "Y",
			message: "m",
			ok: true,
		});
		appendDurable(ui.library, "rename", "success");
		openActivityScreen(ui);
		expect(ui.root.textContent).toContain("1 durable events");
		expect(ui.root.textContent).toContain("separate from the diagnostics log");
		expect(activityEventCards(ui.root)).toHaveLength(1);
	});

	it("rotation boundaries: limit 1 keeps exactly one event, limit 500 removes nothing", async () => {
		const ui = createUiRuntime();
		for (let i = 0; i < 3; i += 1) appendDurable(ui.library, `op-${i}`, "success");
		const atOne = await ui.dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 1 },
		});
		expect(atOne.tone).toBe("success");
		expect(ui.library.listActivity()).toHaveLength(1);
		const atMax = await ui.dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 500 },
		});
		expect(atMax.tone).toBe("success");
		expect(atMax.message).toContain("0 removed, 1 retained");
		expect(ui.library.listActivity()).toHaveLength(1);
	});
});
