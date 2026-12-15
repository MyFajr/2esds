import { describe, expect, it, vi } from "vitest";

const modalHarness = vi.hoisted(() => ({
	instances: [] as Array<{
		onClose?: () => void;
		contentEl: { empty: ReturnType<typeof vi.fn> };
		open: () => void;
		close: () => void;
	}>,
}));

vi.mock("obsidian", () => ({
	Modal: class {
		contentEl = { empty: vi.fn() };
		constructor() {
			modalHarness.instances.push(this);
		}
		open(): void {}
		close(): void {
			this.onClose?.();
		}
		onClose = (): void => {};
	},
	Setting: class {},
	requireApiVersion: vi.fn(() => false),
}));

import type { App } from "obsidian";
import type { ParsedZipPackage } from "../../../src/features/persistence/zip-container";
import type { ImportReport } from "../../../src/features/persistence/package-file-io";
import type { ImportConflict } from "../../../src/features/persistence/package-import";
import { ObsidianPackageFileIO } from "../../../src/platform/obsidian/persistence/package-file-io";

describe("Obsidian package modal cancellation contract", () => {
	it("resolves import-mode cancellation once when the native modal closes", async () => {
		modalHarness.instances.length = 0;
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
		modalHarness.instances.length = 0;
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const archive = {
			nestedArchives: [{ path: "nested.zip" }],
		} as unknown as ParsedZipPackage;
		const pending = fileIO.reviewNestedArchives(archive);
		const modal = modalHarness.instances.at(-1);

		modal?.onClose?.();
		modal?.onClose?.();

		await expect(pending).resolves.toBeNull();
		expect(modal?.contentEl.empty).toHaveBeenCalled();
	});

	it("settles import-report completion when the modal is dismissed", async () => {
		modalHarness.instances.length = 0;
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
		modalHarness.instances.length = 0;
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewImportEntries([], []);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});

	it("resolves export-entry selection as cancelled when dismissed", async () => {
		modalHarness.instances.length = 0;
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewExportEntries([], "palette", []);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});

	it("resolves conflict review as cancelled when dismissed", async () => {
		modalHarness.instances.length = 0;
		const fileIO = new ObsidianPackageFileIO({} as App, {} as Document);
		const pending = fileIO.reviewConflicts([{} as ImportConflict]);
		const modal = modalHarness.instances.at(-1);
		modal?.onClose?.();
		await expect(pending).resolves.toBeNull();
	});

});
