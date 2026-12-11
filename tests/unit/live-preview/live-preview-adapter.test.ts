import { describe, expect, it, vi } from "vitest";
import type { Plugin } from "obsidian";
import { registerLivePreviewLeafHandler } from "../../../src/platform/obsidian/live-preview/live-preview-adapter";

describe("Live Preview lifecycle registration", () => {
	it("does not apply the deferred layout callback or active-leaf event after plugin unload", () => {
		const eventCallbacks: Array<() => void> = [];
		const layoutReadyCallbacks: Array<() => void> = [];
		const cleanupCallbacks: Array<() => void> = [];
		const registerEvent = vi.fn();
		const register = vi.fn((callback: () => void) => {
			cleanupCallbacks.push(callback);
		});
		const workspace = {
			on: vi.fn((_event: string, callback: () => void) => {
				eventCallbacks.push(callback);
				return {};
			}),
			onLayoutReady: vi.fn((callback: () => void) => {
				layoutReadyCallbacks.push(callback);
			}),
			getMostRecentLeaf: vi.fn(() => null),
		};
		const plugin = {
			app: { workspace },
			registerEvent,
			register,
		} as unknown as Plugin;
		const getSession = vi.fn(() => null);

		const { applyActive } = registerLivePreviewLeafHandler(plugin, getSession);
		expect(register).toHaveBeenCalledOnce();
		expect(registerEvent).toHaveBeenCalledOnce();

		for (const cleanup of cleanupCallbacks) cleanup();
		for (const callback of layoutReadyCallbacks) callback();
		for (const callback of eventCallbacks) callback();
		applyActive();

		expect(getSession).not.toHaveBeenCalled();
		expect(workspace.getMostRecentLeaf).not.toHaveBeenCalled();
	});
});
