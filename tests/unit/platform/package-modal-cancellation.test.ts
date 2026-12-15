import { describe, expect, it, vi } from "vitest";

const modalHarness = vi.hoisted(() => ({
	instances: [] as Array<{
		onOpen?: () => void;
		onClose?: () => void;
		contentEl: {
			empty: ReturnType<typeof vi.fn>;
			createEl: ReturnType<typeof vi.fn>;
		};
		open: () => void;
		close: () => void;
	}>,
	buttonHandlers: [] as Array<() => void>,
	buttonDisabled: [] as boolean[],
}));

vi.mock("obsidian", () => ({
	Modal: class {
		contentEl = { empty: vi.fn(), createEl: vi.fn(() => ({})) };
		constructor() {
			modalHarness.instances.push(this);
		}
		open(): void {}
		close(): void {
			this.onClose?.();
		}
		onOpen(): void {}
		onClose(): void {}
	},
	Setting: class {
		setName(): this {
			return this;
		}
		setDesc(): this {
			return this;
		}
		addButton(
			callback: (button: {
				setButtonText: (value: string) => unknown;
				setDisabled: (value: boolean) => unknown;
				setCta: () => unknown;
				onClick: (handler: () => void) => unknown;
			}) => void,
		): this {
			const button = {
				setButtonText: () => button,
				setDisabled: (value: boolean) => {
					modalHarness.buttonDisabled.push(value);
					return button;
				},
				setCta: () => button,
				onClick: (handler: () => void) => {
					modalHarness.buttonHandlers.push(handler);
					return button;
				},
			};
			callback(button);
			return this;
		}
	},

	requireApiVersion: vi.fn(() => false),
}));

vi.mock("../../../src/features/persistence/zip-container", () => ({
	importRecordKey: vi.fn(() => "record"),
	openNestedLibraryZip: vi.fn(),
}));

import { openNestedLibraryZip } from "../../../src/features/persistence/zip-container";
import type { App } from "obsidian";
import type { ParsedZipPackage } from "../../../src/features/persistence/zip-container";
import type { ImportReport } from "../../../src/features/persistence/package-file-io";
import type { ImportConflict } from "../../../src/features/persistence/package-import";
import { ObsidianPackageFileIO } from "../../../src/platform/obsidian/persistence/package-file-io";

describe("Obsidian package modal cancellation contract", () => {
	const resetHarness = () => {
		modalHarness.instances.length = 0;
		modalHarness.buttonHandlers.length = 0;
		modalHarness.buttonDisabled.length = 0;
		vi.mocked(openNestedLibraryZip).mockReset();
	};

	it("resolves import-mode cancellation once when the native modal closes", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.chooseImportMode();
		const modal = modalHarness.instances.at(-1);

		expect(modal).toBeDefined();
		modal?.onClose?.();
		modal?.onClose?.();

		await expect(pending).resolves.toBeNull();
		expect(modal?.contentEl.empty).toHaveBeenCalled();
	});

	it("resolves nested-archive review as cancelled when its modal closes", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const archive = {
			nestedArchives: [{ path: "nested.zip" }],
		} as unknown as ParsedZipPackage;
		const pending = void fileIO.reviewNestedArchives(archive);
		const modal = modalHarness.instances.at(-1);

		modal?.onClose?.();
		modal?.onClose?.();

		await expect(pending).resolves.toBeNull();
		expect(modal?.contentEl.empty).toHaveBeenCalled();
	});

	it("recovers from a rejected nested-archive open and leaves retry available", async () => {
		resetHarness();
		vi.mocked(openNestedLibraryZip).mockRejectedValue(new Error("archive read failed"));
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const archive = {
			depth: 0,
			diagnostics: [],
			nestedArchives: [{ path: "nested.zip" }],
		} as unknown as ParsedZipPackage;
		void fileIO.reviewNestedArchives(archive);
		const modal = modalHarness.instances.at(-1);
		modal?.onOpen?.();
		const openButton = modalHarness.buttonHandlers[0];
		expect(openButton).toBeTypeOf("function");

		openButton?.();
		await Promise.resolve();
		await Promise.resolve();

		expect(openNestedLibraryZip).toHaveBeenCalledWith(archive, "nested.zip");
		expect(modal?.contentEl.createEl).toHaveBeenCalledWith("p", {
			text: "Could not open nested archive: archive read failed",
		});
		expect(modalHarness.buttonDisabled).toContain(false);
	});

	it("does not render a nested-archive result after the modal has closed", async () => {
		resetHarness();
		let resolveOpen:
			((value: Awaited<ReturnType<typeof openNestedLibraryZip>>) => void) | undefined;
		vi.mocked(openNestedLibraryZip).mockReturnValue(
			new Promise<Awaited<ReturnType<typeof openNestedLibraryZip>>>((resolve) => {
				resolveOpen = resolve;
			}),
		);
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const archive = {
			depth: 0,
			diagnostics: [],
			nestedArchives: [{ path: "nested.zip" }],
		} as unknown as ParsedZipPackage;
		void fileIO.reviewNestedArchives(archive);
		const modal = modalHarness.instances.at(-1);
		modal?.onOpen?.();
		modalHarness.buttonHandlers[0]?.();
		const rendersBeforeClose = modal?.contentEl.createEl.mock.calls.length ?? 0;
		modal?.onClose?.();
		resolveOpen?.({
			ok: true,
			depth: 1,
			diagnostics: [],
			nestedArchives: [],
			value: {},
			budget: {},
		} as unknown as Awaited<ReturnType<typeof openNestedLibraryZip>>);
		await Promise.resolve();
		await Promise.resolve();

		expect(modal?.contentEl.createEl).toHaveBeenCalledTimes(rendersBeforeClose);
	});

	it("settles import-report completion when the modal is dismissed", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const report = {
			imported: 0,
			skipped: 0,
			failed: [],
			diagnostics: [],
			nestedArchives: [],
		} as unknown as ImportReport;
		const pending = fileIO.showImportReport(report);
		const modal = modalHarness.instances.at(-1);

		modal?.onClose?.();
		modal?.onClose?.();

		await expect(pending).resolves.toBeUndefined();
		expect(modal?.contentEl.empty).toHaveBeenCalled();
	});

	it("resolves import-entry selection as cancelled when dismissed", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewImportEntries([], []);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});

	it("resolves export-entry selection as cancelled when dismissed", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewExportEntries([], "palette", []);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});

	it("resolves conflict review as cancelled when dismissed", async () => {
		resetHarness();
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewConflicts([{} as ImportConflict]);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});
});
