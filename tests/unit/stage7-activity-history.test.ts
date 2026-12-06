import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import { SelectionModel } from "../../src/features/selection/selection-model";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function createRuntime() {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository([]);
	const nav = new NavigationController();
	const activityLog = new ActivityLog();
	const stored: { data: unknown } = { data: null };
	const host: PluginDataHost = {
		loadData: async () => stored.data,
		saveData: async (data: unknown) => {
			stored.data = data;
		},
	};
	const session = new LibrarySession(library, catalogs, host);
	registerNavigationActions(
		dispatcher,
		nav,
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		activityLog,
	);
	return { dispatcher, library, catalogs, nav, activityLog, stored };
}

function appendDurable(
	library: MemoryLibraryRepository,
	operation: string,
	result: "success" | "partial" | "failed" | "cancelled",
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
	});
}

describe("AUD-008 durable Activity History", () => {
	it("open activity-log reports the durable history, not the volatile diagnostics log", async () => {
		const { dispatcher, library, activityLog } = createRuntime();
		appendDurable(library, "rename", "success");
		appendDurable(library, "trash", "failed");
		activityLog.append({ actionId: "diagnostics-only", code: "X", message: "m", ok: true });
		const result = await dispatcher.dispatch(
			"action.library.open.activity-log",
			STAGE7_CONTEXT,
		);
		expect(result.tone).toBe("success");
		expect(result.message).toContain("Activity history (durable): 2 events");
	});

	it("filter matches durable events by result/source without mutating", async () => {
		const { dispatcher, library } = createRuntime();
		appendDurable(library, "rename", "success");
		appendDurable(library, "trash", "failed");
		appendDurable(library, "restore", "failed");
		const before = library.listActivity().length;
		const result = await dispatcher.dispatch("action.activity-log.filter", {
			...STAGE7_CONTEXT,
			input: { result: "failed" },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("2 of 3 events");
		expect(library.listActivity().length).toBe(before);
	});

	it("filter rejects unsupported values without changing data", async () => {
		const { dispatcher, library } = createRuntime();
		appendDurable(library, "rename", "success");
		const result = await dispatcher.dispatch("action.activity-log.filter", {
			...STAGE7_CONTEXT,
			input: { result: "bogus" },
		});
		expect(result.tone).toBe("warning");
		expect(library.listActivity().length).toBe(1);
	});

	it("event.open returns read-only details and warns for unknown ids", async () => {
		const { dispatcher, library } = createRuntime();
		const event = appendDurable(library, "favorite", "success");
		const found = await dispatcher.dispatch("action.activity-log.event.open", {
			...STAGE7_CONTEXT,
			input: { eventId: event.id },
		});
		expect(found.tone).toBe("success");
		expect(found.message).toContain("favorite [success]");
		const missing = await dispatcher.dispatch("action.activity-log.event.open", {
			...STAGE7_CONTEXT,
			input: { eventId: "act-nope" },
		});
		expect(missing.tone).toBe("warning");
		expect(library.listActivity().length).toBe(1);
	});

	it("clear requires confirmation and never touches library records, favorites, trash or journal data", async () => {
		const { dispatcher, library } = createRuntime();
		const created = library.createPalette({ name: "Keep me" });
		expect(created.ok).toBe(true);
		const id = created.value!.id;
		library.setFavorite("palette", id, true, 1);
		library.trash("palette", id, 2);
		appendDurable(library, "rename", "success");
		const eventsBeforeClear = library.listActivity().length;
		expect(eventsBeforeClear).toBeGreaterThan(1);
		const denied = await dispatcher.dispatch("action.activity-log.clear", STAGE7_CONTEXT);
		expect(denied.tone).toBe("warning");
		expect(library.listActivity().length).toBe(eventsBeforeClear);
		const result = await dispatcher.dispatch("action.activity-log.clear", {
			...STAGE7_CONTEXT,
			input: { confirmed: true },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("durable readback verified");
		expect(library.listActivity().length).toBe(1);
		expect(library.listActivity()[0]?.operation).toBe("activity.clear");
		expect(library.get("palette", id)?.trashedAt).not.toBeNull();
		expect(library.listTrash()).toHaveLength(1);
		expect(library.listRecents("palette")).toHaveLength(0);
	});

	it("clear meta-event does not self-generate across repeated clears", async () => {
		const { dispatcher, library } = createRuntime();
		appendDurable(library, "rename", "success");
		await dispatcher.dispatch("action.activity-log.clear", {
			...STAGE7_CONTEXT,
			input: { confirmed: true },
		});
		await dispatcher.dispatch("action.activity-log.clear", {
			...STAGE7_CONTEXT,
			input: { confirmed: true },
		});
		expect(library.listActivity().length).toBe(1);
	});

	it("rotate keeps the newest events with durable readback and rejects invalid limits", async () => {
		const { dispatcher, library } = createRuntime();
		const events = [];
		for (let i = 0; i < 10; i += 1) {
			events.push(appendDurable(library, `op-${i}`, "success"));
		}
		const bad = await dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 0 },
		});
		expect(bad.tone).toBe("warning");
		const tooBig = await dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 501 },
		});
		expect(tooBig.tone).toBe("warning");
		const result = await dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 3 },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("7 removed, 3 retained");
		const retained = library.listActivity();
		expect(retained).toHaveLength(3);
		expect(retained.map((event) => event.id)).toEqual(
			events
				.slice(-3)
				.reverse()
				.map((event) => event.id),
		);
	});

	it("rotate survives a reload: persisted snapshot readback in a fresh repository", async () => {
		const { dispatcher, library, stored } = createRuntime();
		for (let i = 0; i < 8; i += 1) appendDurable(library, `op-${i}`, "success");
		const result = await dispatcher.dispatch("action.activity-log.rotate", {
			...STAGE7_CONTEXT,
			input: { limit: 4 },
		});
		expect(result.tone).toBe("success");
		const envelope = stored.data as { library?: { activityEvents?: unknown[] } } | null;
		expect(envelope?.library?.activityEvents).toHaveLength(4);
		const reloaded = new MemoryLibraryRepository();
		const raw = envelope?.library as unknown as Parameters<
			MemoryLibraryRepository["importSnapshot"]
		>[0];
		expect(reloaded.importSnapshot(raw, "replace").ok).toBe(true);
		expect(reloaded.listActivity()).toHaveLength(4);
	});
});
