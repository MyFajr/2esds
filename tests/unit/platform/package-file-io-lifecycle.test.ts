import { describe, expect, it, vi } from "vitest";
import type { App, Component } from "obsidian";

vi.mock("obsidian", () => ({
	Modal: class Modal {},
	Setting: class Setting {},
	requireApiVersion: vi.fn(() => false),
}));

import { ObsidianPackageFileIO } from "../../../src/platform/obsidian/persistence/package-file-io";

describe("ObsidianPackageFileIO lifecycle", () => {
	it("removes pending file-picker listeners and resolves cancellation when the owner unloads", async () => {
		const listeners = new Map<string, EventListener>();
		const input = {
			type: "",
			accept: "",
			addClass: vi.fn(),
			addEventListener: vi.fn((type: string, callback: EventListener) => {
				listeners.set(type, callback);
			}),
			removeEventListener: vi.fn((type: string) => {
				listeners.delete(type);
			}),
			remove: vi.fn(),
			click: vi.fn(),
			files: null,
		} as unknown as HTMLInputElement & { addClass: (...classes: string[]) => void };
		const documentLike = {
			defaultView: {},
			body: {
				createEl: vi.fn(() => input),
				appendChild: vi.fn(),
			},
		} as unknown as Document;
		const ownerCleanupCallbacks: Array<() => void> = [];
		const owner = {
			register: vi.fn((callback: () => void) => {
				ownerCleanupCallbacks.push(callback);
			}),
		} as unknown as Component;
		const fileIO = new ObsidianPackageFileIO({} as App, documentLike, owner);

		const picked = fileIO.pickZipFile();

		expect(listeners.size).toBe(2);
		expect(input.click).toHaveBeenCalledOnce();
		expect(ownerCleanupCallbacks).toHaveLength(1);

		ownerCleanupCallbacks[0]?.();
		await expect(picked).resolves.toBeNull();

		expect(listeners.size).toBe(0);
		expect(input.removeEventListener).toHaveBeenCalledTimes(2);
		expect(input.remove).toHaveBeenCalledOnce();
	});
});
