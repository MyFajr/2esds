import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
	apiVersion: "1.5.0",
	Notice: vi.fn(),
	Platform: { isAndroidApp: false },
	Plugin: class Plugin {},
	WorkspaceLeaf: class WorkspaceLeaf {},
	TFile: class TFile {},
	Modal: class Modal {},
	Setting: class Setting {},
	ItemView: class ItemView {},
	setIcon: vi.fn(),
	requireApiVersion: vi.fn(() => false),
}));

import { Notice } from "obsidian";
import { ESDSPlugin } from "../../../src/app/lifecycle/plugin";
import { ESDS_VIEW_TYPE } from "../../../src/platform/obsidian/view/esds-main-view";

type WorkspaceHarness = {
	getLeavesOfType: ReturnType<typeof vi.fn>;
	getRightLeaf: ReturnType<typeof vi.fn>;
	getLeaf: ReturnType<typeof vi.fn>;
	revealLeaf: ReturnType<typeof vi.fn>;
	setActiveLeaf: ReturnType<typeof vi.fn>;
};

function createPlugin(workspace: Partial<WorkspaceHarness>): ESDSPlugin {
	const plugin = Object.create(ESDSPlugin.prototype) as ESDSPlugin;
	Object.assign(plugin, {
		app: {
			workspace: {
				getLeavesOfType: vi.fn(() => []),
				getRightLeaf: vi.fn(() => null),
				getLeaf: vi.fn(() => null),
				revealLeaf: vi.fn(async () => undefined),
				setActiveLeaf: vi.fn(),
				...workspace,
			},
		},
		libraryLoadOk: true,
		librarySession: { markUnhealthy: vi.fn() },
	});
	return plugin;
}

function hostActivation(plugin: ESDSPlugin): () => Promise<void> {
	return (plugin as unknown as { activateMainView: () => Promise<void> }).activateMainView.bind(
		plugin,
	);
}

describe("ESDS Obsidian host API contract", () => {
	afterEach(() => {
		vi.clearAllMocks();
	});

	it("reuses an existing ESDS leaf and activates it with focus", async () => {
		const leaf = { setViewState: vi.fn(async () => undefined) };
		const workspace = {
			getLeavesOfType: vi.fn(() => [leaf]),
			getRightLeaf: vi.fn(),
			getLeaf: vi.fn(),
			revealLeaf: vi.fn(async () => undefined),
			setActiveLeaf: vi.fn(),
		};
		const plugin = createPlugin(workspace);

		await hostActivation(plugin)();

		expect(workspace.getLeavesOfType).toHaveBeenCalledWith(ESDS_VIEW_TYPE);
		expect(leaf.setViewState).toHaveBeenCalledWith({ type: ESDS_VIEW_TYPE, active: true });
		expect(workspace.getRightLeaf).not.toHaveBeenCalled();
		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(leaf, { focus: true });
	});

	it("uses the right leaf when no ESDS view exists", async () => {
		const leaf = { setViewState: vi.fn(async () => undefined) };
		const workspace = {
			getLeavesOfType: vi.fn(() => []),
			getRightLeaf: vi.fn(() => leaf),
			getLeaf: vi.fn(),
			revealLeaf: vi.fn(async () => undefined),
			setActiveLeaf: vi.fn(),
		};
		const plugin = createPlugin(workspace);

		await hostActivation(plugin)();

		expect(workspace.getRightLeaf).toHaveBeenCalledWith(false);
		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(leaf.setViewState).toHaveBeenCalledWith({ type: ESDS_VIEW_TYPE, active: true });
		expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(leaf, { focus: true });
	});

	it("falls back to a new leaf when the right leaf is unavailable", async () => {
		const leaf = { setViewState: vi.fn(async () => undefined) };
		const workspace = {
			getLeavesOfType: vi.fn(() => []),
			getRightLeaf: vi.fn(() => null),
			getLeaf: vi.fn(() => leaf),
			revealLeaf: vi.fn(async () => undefined),
			setActiveLeaf: vi.fn(),
		};
		const plugin = createPlugin(workspace);

		await hostActivation(plugin)();

		expect(workspace.getLeaf).toHaveBeenCalledWith(true);
		expect(leaf.setViewState).toHaveBeenCalledWith({ type: ESDS_VIEW_TYPE, active: true });
		expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(leaf, { focus: true });
	});

	it("reports host activation failures instead of leaking an unhandled rejection", async () => {
		const workspace = {
			getLeavesOfType: vi.fn(() => []),
			getRightLeaf: vi.fn(() => ({
				setViewState: vi.fn(async () => {
					throw new Error("workspace unavailable");
				}),
			})),
			revealLeaf: vi.fn(),
			setActiveLeaf: vi.fn(),
		};
		const plugin = createPlugin(workspace);

		await expect(hostActivation(plugin)()).resolves.toBeUndefined();

		expect(Notice).toHaveBeenCalledWith(
			"2ESDS could not open its library view: workspace unavailable",
		);
		expect(workspace.revealLeaf).not.toHaveBeenCalled();
	});

	it("marks the library unhealthy after an external plugin-data change", () => {
		const plugin = createPlugin({});
		const session = (
			plugin as unknown as {
				librarySession: { markUnhealthy: ReturnType<typeof vi.fn> };
			}
		).librarySession;

		plugin.onExternalSettingsChange();

		expect(session.markUnhealthy).toHaveBeenCalledWith(
			"Plugin data changed externally. Reload the plugin before editing.",
		);
		expect(Notice).toHaveBeenCalledWith(
			"ESDS data changed outside Obsidian. Reload the plugin before editing to avoid overwriting newer changes.",
		);
	});

	it("does not repeat external-change handling after startup has already failed", () => {
		const plugin = createPlugin({});
		Object.assign(plugin, { libraryLoadOk: false });

		plugin.onExternalSettingsChange();

		const session = (
			plugin as unknown as {
				librarySession: { markUnhealthy: ReturnType<typeof vi.fn> };
			}
		).librarySession;
		expect(session.markUnhealthy).not.toHaveBeenCalled();
		expect(Notice).not.toHaveBeenCalled();
	});
});
