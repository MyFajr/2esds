import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import { encodeLibraryZip } from "../../src/features/persistence/zip-container";
import type { PackageFileIO } from "../../src/features/persistence/package-file-io";
import { buttonByLabel, createUiRuntime, findByAttr, findAll, flush } from "../helpers/ui-harness";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function fileIOMock(overrides: Partial<PackageFileIO> = {}): PackageFileIO {
	return {
		pickZipFile: async () => null,
		saveZipFile: async () => undefined,
		chooseImportMode: async () => "replace",
		reviewConflicts: async () => ({}),
		showImportReport: async () => undefined,
		...overrides,
	};
}

async function zipBytes(source: MemoryLibraryRepository): Promise<Uint8Array> {
	const pkg = buildLibraryPackage(source.exportSnapshot().records, []);
	const encoded = await encodeLibraryZip(pkg);
	if (!encoded.ok) throw new Error(`ZIP fixture failed: ${encoded.message}`);
	return encoded.bytes;
}

function focusObject(
	ui: ReturnType<typeof createUiRuntime>,
	kind: "palette" | "background",
	id: string,
): void {
	ui.nav.navigate("details-preview", { libraryKind: kind, focusedItemId: id });
	ui.renderer.render(ui.root as unknown as HTMLElement);
}

describe("AUD-006 open actions and export/import gaps (Task 29 Batch 3)", () => {
	it("warns when export cancellation is requested with no active export", async () => {
		const ui = createUiRuntime();
		const result = await ui.dispatcher.dispatch("action.export.cancel", STAGE7_CONTEXT);
		expect(result.tone).toBe("warning");
		expect(result.message).toBe("No active export operation to cancel; nothing was changed");
	});

	it("cancels an in-flight object export before the save commit point and clears the operation", async () => {
		let saved = 0;
		const ui = createUiRuntime({
			fileIO: fileIOMock({
				saveZipFile: async () => {
					saved += 1;
				},
			}),
		});
		const created = ui.library.createPalette({ name: "Export me" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		focusObject(ui, "palette", created.value.id);

		const exportPromise = ui.dispatcher.dispatch("action.object.export", STAGE7_CONTEXT);
		const cancel = await ui.dispatcher.dispatch("action.export.cancel", STAGE7_CONTEXT);
		expect(cancel.tone).toBe("success");
		expect(cancel.message).toBe("Export cancellation requested; no file will be saved");
		const exportResult = await exportPromise;
		expect(exportResult.tone).toBe("warning");
		expect(exportResult.message).toBe("Export cancelled before save; no file was written");
		expect(saved).toBe(0);

		const lateCancel = await ui.dispatcher.dispatch("action.export.cancel", STAGE7_CONTEXT);
		expect(lateCancel.tone).toBe("warning");
		expect(lateCancel.message).toBe(
			"No active export operation to cancel; nothing was changed",
		);
	});

	it("cancels an in-flight library export before the save commit point", async () => {
		let saved = 0;
		const ui = createUiRuntime({
			fileIO: fileIOMock({
				saveZipFile: async () => {
					saved += 1;
				},
			}),
		});
		ui.library.createPalette({ name: "Library export palette" });

		const exportPromise = ui.dispatcher.dispatch("action.library.export", STAGE7_CONTEXT);
		const cancel = await ui.dispatcher.dispatch("action.export.cancel", STAGE7_CONTEXT);
		expect(cancel.tone).toBe("success");
		const exportResult = await exportPromise;
		expect(exportResult.message).toBe("Export cancelled before save; no file was written");
		expect(saved).toBe(0);
	});

	it("completes an uninterrupted object export and calls the save commit point", async () => {
		let saved = 0;
		const ui = createUiRuntime({
			fileIO: fileIOMock({
				saveZipFile: async () => {
					saved += 1;
				},
			}),
		});
		const created = ui.library.createPalette({ name: "Keep me" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		focusObject(ui, "palette", created.value.id);

		const result = await ui.dispatcher.dispatch("action.object.export", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(saved).toBe(1);
	});

	it("warns when a background import receives a palette-only package", async () => {
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Palette only" });
		const bytes = await zipBytes(source);
		const ui = createUiRuntime({ fileIO: fileIOMock({ pickZipFile: async () => bytes }) });

		const result = await ui.dispatcher.dispatch("action.import.background", STAGE7_CONTEXT);
		expect(result.tone).toBe("warning");
		expect(result.message).toBe("No background records in the package; nothing was imported");
		expect(ui.library.list("palette")).toHaveLength(0);
	});

	it("imports a background package through action.import.background", async () => {
		const source = new MemoryLibraryRepository();
		const background = source.createBackground({ name: "Imported background" });
		if (!background.ok || !background.value) throw new Error("Background fixture failed");
		const bytes = await zipBytes(source);
		const ui = createUiRuntime({ fileIO: fileIOMock({ pickZipFile: async () => bytes }) });

		const result = await ui.dispatcher.dispatch("action.import.background", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(ui.library.get("background", background.value.id)?.name).toBe("Imported background");
	});

	it("scopes a palette import of a mixed package to palette records and palette categories", async () => {
		const source = new MemoryLibraryRepository();
		const paletteCategory = source.createCategory({
			name: "Palette category",
			ownerKind: "palette",
		});
		const palette = source.createPalette({ name: "Mixed palette" });
		const backgroundCategory = source.createCategory({
			name: "Background category",
			ownerKind: "background",
		});
		const background = source.createBackground({ name: "Mixed background" });
		if (!palette.ok || !palette.value || !background.ok || !background.value) {
			throw new Error("Mixed package fixtures failed");
		}
		const bytes = await zipBytes(source);
		const ui = createUiRuntime({ fileIO: fileIOMock({ pickZipFile: async () => bytes }) });

		const result = await ui.dispatcher.dispatch("action.import.palette", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(ui.library.get("palette", palette.value.id)?.name).toBe("Mixed palette");
		expect(
			ui.library.list("category").some((record) => record.id === paletteCategory.value?.id),
		).toBe(true);
		expect(ui.library.get("background", background.value.id)).toBeNull();
		expect(
			ui.library
				.list("category")
				.some((record) => record.id === backgroundCategory.value?.id),
		).toBe(false);
	});

	it("imports both kinds through action.import.bundle from a mixed package", async () => {
		const source = new MemoryLibraryRepository();
		source.createCategory({ name: "Palette category", ownerKind: "palette" });
		const palette = source.createPalette({ name: "Bundle palette" });
		const background = source.createBackground({ name: "Bundle background" });
		if (!palette.ok || !palette.value || !background.ok || !background.value) {
			throw new Error("Bundle package fixtures failed");
		}
		const bytes = await zipBytes(source);
		const ui = createUiRuntime({ fileIO: fileIOMock({ pickZipFile: async () => bytes }) });

		const result = await ui.dispatcher.dispatch("action.import.bundle", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(ui.library.get("palette", palette.value.id)?.name).toBe("Bundle palette");
		expect(ui.library.get("background", background.value.id)?.name).toBe("Bundle background");
	});

	it("keeps the discrete import pipeline cancellable before commit", async () => {
		const source = new MemoryLibraryRepository();
		source.createPalette({ name: "Discrete palette" });
		const bytes = await zipBytes(source);
		const ui = createUiRuntime();

		const inspected = await ui.dispatcher.dispatch("action.import.inspect", {
			...STAGE7_CONTEXT,
			input: { bytes },
		});
		expect(inspected.tone).toBe("success");
		const cancelled = await ui.dispatcher.dispatch("action.import.cancel", STAGE7_CONTEXT);
		expect(cancelled.tone).toBe("success");
		const committed = await ui.dispatcher.dispatch("action.import.commit", {
			...STAGE7_CONTEXT,
			input: { mode: "replace" },
		});
		expect(committed.tone).toBe("warning");
		expect(committed.message).toBe("Run import inspect first; nothing was committed");
		expect(ui.library.list("palette")).toHaveLength(0);
	});

	it("opens the versions overlay from details, restores a version and closes", async () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "Versioned" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const id = created.value.id;
		library.update("palette", id, created.value.revision, { name: "Versioned v2" });
		const ui = createUiRuntime({
			library,
			seed: [
				{
					ref: { libraryKind: "palette", id },
					name: "Versioned v2",
					categoryId: "grammar",
					updatedAt: created.value.updatedAt,
					favorite: false,
					lastOpenedAt: null,
					createdAt: 1,
					lastUsedAt: null,
				},
			],
		});
		focusObject(ui, "palette", id);

		buttonByLabel(ui.root, "Version history")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().overlayId).toBe("object-versions");
		const overlay = findByAttr(ui.root, "data-esds-object-versions-overlay", "true");
		expect(overlay).not.toBeNull();
		const rows = findAll(ui.root, (el) => Boolean(el.getAttribute("data-esds-object-version")));
		expect(rows).toHaveLength(1);
		expect(rows[0]!.getAttribute("data-esds-object-version")).toBe(
			ui.library.listObjectVersions("palette", id)[0]?.id,
		);
		expect(rows[0]!.textContent).toContain("r1");
		expect(rows[0]!.textContent).toContain("edit");

		const restoreButton = findAll(rows[0]!, (el) => el.tagName === "BUTTON")[0]!;
		restoreButton.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("Versioned v2");
		expect(buttonByLabel(ui.root, "Восстановить")).not.toBeNull();
		buttonByLabel(ui.root, "Отмена")!.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("Versioned v2");
		expect(buttonByLabel(ui.root, "Восстановить")).toBeNull();

		const rowAgain = findByAttr(
			ui.root,
			"data-esds-object-version",
			ui.library.listObjectVersions("palette", id)[0]!.id,
		)!;
		const restoreAgain = findAll(rowAgain, (el) => el.tagName === "BUTTON")[0]!;
		restoreAgain.dispatch("click");
		await flush();
		buttonByLabel(ui.root, "Восстановить")!.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("Versioned");

		buttonByLabel(ui.root, "Close versions")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().overlayId).toBeNull();
		expect(findByAttr(ui.root, "data-esds-object-versions-overlay", "true")).toBeNull();
	});

	it("warns without opening the overlay when the focused object has no version history", async () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "No versions yet" });
		if (!created.ok || !created.value) throw new Error("Palette fixture failed");
		const ui = createUiRuntime({
			library,
			seed: [
				{
					ref: { libraryKind: "palette", id: created.value.id },
					name: "No versions yet",
					categoryId: "grammar",
					updatedAt: created.value.updatedAt,
					favorite: false,
					lastOpenedAt: null,
					createdAt: 1,
					lastUsedAt: null,
				},
			],
		});
		focusObject(ui, "palette", created.value.id);

		const result = await ui.dispatcher.dispatch("action.object.versions.open", STAGE7_CONTEXT);
		expect(result.tone).toBe("warning");
		expect(result.message).toBe("No version history recorded for this object yet");
		expect(ui.nav.getState().overlayId).toBeNull();
		expect(findByAttr(ui.root, "data-esds-object-versions-overlay", "true")).toBeNull();
	});

	it("opens the operation report overlay from home and closes it", async () => {
		const ui = createUiRuntime();
		ui.library.appendActivity({
			operationId: null,
			operation: "rename",
			result: "success",
			recordKind: "palette",
			recordId: "pal-1",
			displayName: "Reported palette",
			description: "renamed Reported palette",
			beforeHash: null,
			afterHash: null,
			reversible: false,
			undoRef: null,
			source: "ui",
		});

		buttonByLabel(ui.root, "Отчёт об операции")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().overlayId).toBe("operation-report");
		const overlay = findByAttr(ui.root, "data-esds-operation-report", "true");
		expect(overlay).not.toBeNull();
		expect(ui.root.textContent).toContain(
			"Operation rename [success] renamed Reported palette",
		);

		buttonByLabel(ui.root, "Close report")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().overlayId).toBeNull();
		expect(findByAttr(ui.root, "data-esds-operation-report", "true")).toBeNull();
	});
});
