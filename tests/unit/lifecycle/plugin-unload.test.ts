import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
	apiVersion: "1.5.0",
	Notice: class Notice {},
	Plugin: class Plugin {},
	WorkspaceLeaf: class WorkspaceLeaf {},
	TFile: class TFile {},
	Modal: class Modal {},
	Setting: class Setting {},
	ItemView: class ItemView {},
	setIcon: vi.fn(),
	requireApiVersion: vi.fn(() => false),
}));

import { ESDSPlugin } from "../../../src/app/lifecycle/plugin";
import {
	isExportActive,
	isImportActive,
	setExportActive,
	setImportActive,
} from "../../../src/features/navigation/import-export-activity";

interface TestPersistenceResult {
	ok: boolean;
	code: string;
	message: string;
}

function createPluginHarness(
	librarySession: { persist: () => Promise<TestPersistenceResult> },
	controller: { deactivate: () => void },
): ESDSPlugin {
	const documentLike = {
		querySelectorAll: () => [],
	} as unknown as Document;
	vi.stubGlobal("document", documentLike);
	vi.stubGlobal("activeDocument", documentLike);

	const plugin = Object.create(ESDSPlugin.prototype) as ESDSPlugin;
	Object.assign(plugin, {
		app: {
			workspace: {
				iterateAllLeaves: vi.fn(),
			},
		},
		libraryLoadOk: true,
		librarySession,
		controller,
	});
	return plugin;
}

describe("ESDSPlugin.onunload lifecycle", () => {
	afterEach(() => {
		setImportActive(false);
		setExportActive(false);
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("starts a best-effort save synchronously, releases owned references, and reports a failed result", async () => {
		let resolvePending!: (result: TestPersistenceResult) => void;
		const pending = new Promise<TestPersistenceResult>((resolve) => {
			resolvePending = resolve;
		});
		const persist = vi.fn(() => pending);
		const session = { persist };
		const deactivate = vi.fn();
		const plugin = createPluginHarness(session, { deactivate });
		const runtime = plugin as unknown as {
			librarySession: unknown;
			controller: unknown;
			packageFileIO: unknown;
			pendingImportIntent: unknown;
			pendingImportEntryId: unknown;
		};
		const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

		const returned = plugin.onunload();

		expect(returned).toBeUndefined();
		expect(persist).toHaveBeenCalledOnce();
		expect(deactivate).toHaveBeenCalledOnce();
		expect(runtime.librarySession).toBeNull();
		expect(runtime.controller).toBeNull();
		expect(runtime.packageFileIO).toBeNull();
		expect(runtime.pendingImportIntent).toBeNull();
		expect(runtime.pendingImportEntryId).toBeNull();
		expect(consoleError).not.toHaveBeenCalled();

		resolvePending({
			ok: false,
			code: "SAVE_FAILED",
			message: "storage unavailable",
		});
		await pending;

		expect(consoleError).toHaveBeenCalledWith(
			"[2ESDS] Best-effort persistence during unload was not confirmed",
			"SAVE_FAILED",
			"storage unavailable",
		);
	});

	it("clears transient import and export activity flags when the plugin unloads", () => {
		setImportActive(true);
		setExportActive(true);
		const persist = vi.fn(async () => ({
			ok: true,
			code: "SAVED",
			message: "saved",
		}));
		const plugin = createPluginHarness({ persist }, { deactivate: vi.fn() });

		plugin.onunload();

		expect(isImportActive()).toBe(false);
		expect(isExportActive()).toBe(false);
		const context = (
			plugin as unknown as {
				buildActionContext: () => { activeImport: boolean; activeExport: boolean };
			}
		).buildActionContext();
		expect(context.activeImport).toBe(false);
		expect(context.activeExport).toBe(false);

		plugin.onunload();
		expect(isImportActive()).toBe(false);
		expect(isExportActive()).toBe(false);
	});

	it("does not persist a library whose startup load was already marked unhealthy", () => {
		const documentLike = {
			querySelectorAll: () => [],
		} as unknown as Document;
		vi.stubGlobal("document", documentLike);
		vi.stubGlobal("activeDocument", documentLike);
		const persist = vi.fn(async () => ({
			ok: true,
			code: "SAVED",
			message: "saved",
		}));
		const plugin = Object.create(ESDSPlugin.prototype) as ESDSPlugin;
		Object.assign(plugin, {
			app: { workspace: { iterateAllLeaves: vi.fn() } },
			libraryLoadOk: false,
			librarySession: { persist },
			controller: null,
		});

		plugin.onunload();

		expect(persist).not.toHaveBeenCalled();
	});
});
