import { describe, expect, it, vi } from "vitest";
import type { Plugin } from "obsidian";
import { registerLivePreviewLeafHandler } from "../../../src/platform/obsidian/live-preview/live-preview-adapter";

describe("Live Preview lifecycle registration", () => {
	it("does not apply the deferred layout callback or active-leaf event after plugin unload", () => {
		let eventCallback: (() => void) | null = null;
		let layoutReadyCallback: (() => void) | null = null;
		const cleanupCallbacks: Array<() => void> = [];
		const workspace = {
			on: vi.fn((_event: string, callback: () => void) => {
				eventCallback = callback;
				return {};
			}),
			onLayoutReady: vi.fn((callback: () => void) => {
				layoutReadyCallback = callback;
			}),
			getMostRecentLeaf: vi.fn(() => null),
		};
		const plugin = {
			app: { workspace },
			registerEvent: vi.fn(),
			register: vi.fn((callback: () => void) => {
				cleanupCallbacks.push(callback);
			}),
		} as unknown as Plugin;
		const getSession = vi.fn(() => null);

		const { applyActive } = registerLivePreviewLeafHandler(plugin, getSession);
		expect(plugin.register).toHaveBeenCalledOnce();
		expect(plugin.registerEvent).toHaveBeenCalledOnce();

		for (const cleanup of cleanupCallbacks) cleanup();
		layoutReadyCallback?.();
		eventCallback?.();
		applyActive();

		expect(getSession).not.toHaveBeenCalled();
		expect(workspace.getMostRecentLeaf).not.toHaveBeenCalled();
	});
});
