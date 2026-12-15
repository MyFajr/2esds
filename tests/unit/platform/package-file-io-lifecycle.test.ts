import { describe, expect, it, vi } from "vitest";
import type { App, Component } from "obsidian";

vi.mock("obsidian", () => ({
	Modal: class Modal {},
	Setting: class Setting {},
	requireApiVersion: vi.fn(() => false),
}));

import { ObsidianPackageFileIO } from "../../../src/platform/obsidian/persistence/package-file-io";

function createPickerHarness(file: File | null = null) {
	const listeners = new Map<string, EventListener>();
	const removeEventListener = vi.fn((type: string) => listeners.delete(type));
	const remove = vi.fn();
	const input = {
		type: "",
		accept: "",
		addClass: vi.fn(),
		addEventListener: vi.fn((type: string, callback: EventListener) => {
			listeners.set(type, callback);
		}),
		removeEventListener,
		remove,
		click: vi.fn(),
		files: file ? ([file] as unknown as FileList) : null,
	} as unknown as HTMLInputElement & { addClass: (...classes: string[]) => void };
	const documentLike = {
		defaultView: {},
		body: {
			createEl: vi.fn(() => input),
			appendChild: vi.fn(),
		},
	} as unknown as Document;
	const fileIO = new ObsidianPackageFileIO({} as App, documentLike);
	return {
		fileIO,
		input,
		listeners,
		remove,
		removeEventListener,
		dispatch: (type: string) => listeners.get(type)?.(new Event(type)),
	};
}

describe("ObsidianPackageFileIO lifecycle", () => {
	it("cleans up pending file-picker listeners when the owner unloads", async () => {
		const listeners = new Map<string, EventListener>();
		const addClass = vi.fn();
		const addEventListener = vi.fn((type: string, callback: EventListener) => {
			listeners.set(type, callback);
		});
		const removeEventListener = vi.fn((type: string) => {
			listeners.delete(type);
		});
		const remove = vi.fn();
		const click = vi.fn();
		const input = {
			type: "",
			accept: "",
			addClass,
			addEventListener,
			removeEventListener,
			remove,
			click,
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
		expect(click).toHaveBeenCalledOnce();
		expect(ownerCleanupCallbacks).toHaveLength(1);

		ownerCleanupCallbacks[0]?.();
		await expect(picked).resolves.toBeNull();

		expect(listeners.size).toBe(0);
		expect(removeEventListener).toHaveBeenCalledTimes(2);
		expect(remove).toHaveBeenCalledOnce();
	});

	it("resolves the browser cancel event and removes both listeners", async () => {
		const harness = createPickerHarness();
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("cancel");

		await expect(pending).resolves.toBeNull();
		expect(harness.listeners.size).toBe(0);
		expect(harness.removeEventListener).toHaveBeenCalledTimes(2);
		expect(harness.remove).toHaveBeenCalledOnce();
	});

	it("treats a change event without a selected file as cancellation", async () => {
		const harness = createPickerHarness();
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("change");

		await expect(pending).resolves.toBeNull();
		expect(harness.listeners.size).toBe(0);
	});

	it("rejects a selected file whose extension is not ZIP", async () => {
		const arrayBuffer = vi.fn();
		const file = { name: "notes.txt", size: 12, arrayBuffer } as unknown as File;
		const harness = createPickerHarness(file);
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("change");

		await expect(pending).rejects.toThrow("Choose an ESDS .zip package");
		expect(arrayBuffer).not.toHaveBeenCalled();
		expect(harness.listeners.size).toBe(0);
	});

	it("rejects a ZIP larger than the import limit and cleans up", async () => {
		const arrayBuffer = vi.fn();
		const file = {
			name: "large.zip",
			size: 50 * 1024 * 1024 + 1,
			arrayBuffer,
		} as unknown as File;
		const harness = createPickerHarness(file);
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("change");

		await expect(pending).rejects.toThrow("ZIP exceeds the 50 MiB import limit");
		expect(arrayBuffer).not.toHaveBeenCalled();
		expect(harness.listeners.size).toBe(0);
	});

	it("returns the selected ZIP bytes after a successful read", async () => {
		const file = {
			name: "library.zip",
			size: 3,
			arrayBuffer: vi.fn(async () => new Uint8Array([1, 2, 3]).buffer),
		} as unknown as File;
		const harness = createPickerHarness(file);
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("change");

		await expect(pending).resolves.toEqual(new Uint8Array([1, 2, 3]));
		expect(harness.listeners.size).toBe(0);
		expect(harness.remove).toHaveBeenCalledOnce();
	});

	it("rejects file read failures and still removes picker listeners", async () => {
		const file = {
			name: "broken.zip",
			size: 3,
			arrayBuffer: vi.fn(async () => {
				throw new Error("read failed");
			}),
		} as unknown as File;
		const harness = createPickerHarness(file);
		const pending = harness.fileIO.pickZipFile();

		harness.dispatch("change");

		await expect(pending).rejects.toThrow("read failed");
		expect(harness.listeners.size).toBe(0);
		expect(harness.remove).toHaveBeenCalledOnce();
	});
});
