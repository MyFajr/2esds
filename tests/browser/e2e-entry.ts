import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { MainViewRenderer } from "../../src/features/navigation/main-view-renderer";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { OperationJournal } from "../../src/features/persistence/operation-journal";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import { SelectionModel } from "../../src/features/selection/selection-model";
import type { UiLifecycleOwner } from "../../src/features/shared-ui/contracts";
import { buildLibraryPackage } from "../../src/features/persistence/package-format";
import type {
	ImportReport,
	PackageFileIO,
	ExportSelection,
} from "../../src/features/persistence/package-file-io";
import type { ImportConflictResolutions } from "../../src/features/persistence/library-repository";
import { decodeLibraryZip, encodeLibraryZip } from "../../src/features/persistence/zip-container";
import { UI_ROOT_CLASS } from "../../src/features/shared-ui/tokens";

type BrowserE2EResult = {
	status: "passed" | "failed";
	checks: Record<string, boolean | string | number>;
	errors: string[];
};

function assert(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

function assertSingleCurrentNavigationItem(root: HTMLElement): number {
	const activeItems = root.querySelectorAll(
		'nav[aria-label="Основная навигация"] [aria-current="page"]',
	);
	assert(activeItems.length === 1, "Exactly one bottom-navigation item must be marked current");
	return activeItems.length;
}

async function waitFor(predicate: () => boolean, message: string, timeoutMs = 4000): Promise<void> {
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		if (predicate()) return;
		await new Promise<void>((resolve) => window.setTimeout(resolve, 20));
	}
	throw new Error(`Timed out: ${message}`);
}

async function runBrowserE2E(): Promise<BrowserE2EResult> {
	const checks: BrowserE2EResult["checks"] = {};
	const errors: string[] = [];
	const storage: {
		data: unknown;
		holdNextSave: boolean;
		savePending: boolean;
		releasePendingSave: (() => void) | null;
	} = {
		data: null,
		holdNextSave: false,
		savePending: false,
		releasePendingSave: null,
	};
	const host: PluginDataHost = {
		loadData: async () => storage.data,
		saveData: async (data) => {
			if (storage.holdNextSave) {
				storage.holdNextSave = false;
				storage.savePending = true;
				await new Promise<void>((resolve) => {
					storage.releasePendingSave = resolve;
				});
				storage.savePending = false;
				storage.releasePendingSave = null;
			}
			storage.data = data;
		},
	};

	const library = new MemoryLibraryRepository();
	const created = library.createPalette({ name: "Chromium browser E2E palette" });
	assert(created.ok && created.value, "Synthetic Palette could not be created");
	const recordId = created.value.id;

	const catalogs = new MemoryCatalogRepository([]);
	const journal = new OperationJournal();
	const session = new LibrarySession(library, catalogs, host, journal);
	session.syncCatalogFromLibrary();
	const initialSave = await session.persist();
	assert(initialSave.ok, `Initial durable save failed: ${initialSave.message}`);
	checks.initialDurableSave = true;

	const navigation = new NavigationController();
	const dispatcher = new ActionDispatcher();
	const selection = new SelectionModel();
	const editors = new EditorSession();
	const activityLog = new ActivityLog();
	const importSource = new MemoryLibraryRepository();
	const importSelected = importSource.createPalette({ name: "Chromium ZIP selected palette" });
	const importOmitted = importSource.createPalette({ name: "Chromium ZIP omitted palette" });
	assert(
		importSelected.ok && importSelected.value,
		"ZIP import selection fixture could not be created",
	);
	assert(
		importOmitted.ok && importOmitted.value,
		"ZIP import omission fixture could not be created",
	);
	const importSelectedId = importSelected.value.id;
	const importOmittedId = importOmitted.value.id;
	const conflictingIncoming = {
		...created.value,
		name: "Incoming conflict must be skipped",
		notes: "Synthetic conflict fixture",
	};
	const importArchive = await encodeLibraryZip(
		buildLibraryPackage([conflictingIncoming, importSelected.value, importOmitted.value], []),
	);
	assert(importArchive.ok, "Synthetic import ZIP could not be encoded");
	const createMixedImportFixture = async (prefix: string) => {
		const source = new MemoryLibraryRepository();
		const paletteCategory = source.createCategory({
			name: `${prefix} Palette category`,
			ownerKind: "palette",
		});
		const backgroundCategory = source.createCategory({
			name: `${prefix} Background category`,
			ownerKind: "background",
		});
		assert(
			paletteCategory.ok && paletteCategory.value,
			`${prefix}: Palette category fixture failed`,
		);
		assert(
			backgroundCategory.ok && backgroundCategory.value,
			`${prefix}: Background category fixture failed`,
		);
		const palette = source.createPalette({
			name: `${prefix} Palette`,
			categoryId: paletteCategory.value.id,
		});
		const background = source.createBackground({
			name: `${prefix} Background`,
			categoryId: backgroundCategory.value.id,
			baseColor: "#123456",
		});
		assert(palette.ok && palette.value, `${prefix}: Palette fixture failed`);
		assert(background.ok && background.value, `${prefix}: Background fixture failed`);
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(source.exportSnapshot().records, []),
		);
		assert(encoded.ok, `${prefix}: mixed ZIP fixture could not be encoded`);
		return {
			bytes: encoded.bytes,
			paletteId: palette.value.id,
			paletteCategoryId: paletteCategory.value.id,
			backgroundId: background.value.id,
			backgroundCategoryId: backgroundCategory.value.id,
		};
	};
	let nextPickedBytes: Uint8Array | null = null;
	let nextImportMode: "merge" | "replace" | null = "merge";
	let importModeCalls = 0;
	let nestedArchiveReviewCalls = 0;
	let cancelEntrySelection = false;
	let selectedImportKeys: readonly string[] | null = null;
	let conflictResolutions: ImportConflictResolutions = {};
	let exportSelection: ExportSelection | null = null;
	let savedArchive: Uint8Array | null = null;
	let savedFilename: string | null = null;
	let lastImportReport: ImportReport | null = null;
	let pickerCalls = 0;
	let entryReviewCalls = 0;
	let lastEntryReviewKeys: string[] = [];
	let conflictReviewCalls = 0;
	let exportReviewCalls = 0;
	let importReportCalls = 0;
	const fileIO: PackageFileIO = {
		pickZipFile: async () => {
			pickerCalls += 1;
			const picked = nextPickedBytes;
			nextPickedBytes = null;
			return picked;
		},
		reviewNestedArchives: async (archive) => {
			nestedArchiveReviewCalls += 1;
			return archive;
		},
		saveZipFile: async (bytes, filename) => {
			savedArchive = bytes.slice();
			savedFilename = filename;
		},
		chooseImportMode: async () => {
			importModeCalls += 1;
			return nextImportMode;
		},
		reviewImportEntries: async (records) => {
			entryReviewCalls += 1;
			lastEntryReviewKeys = records.map((record) => record.kind + ":" + record.id);
			if (cancelEntrySelection) return null;
			return {
				selectedKeys:
					selectedImportKeys ?? records.map((record) => record.kind + ":" + record.id),
				categoryDestinations: {},
			};
		},
		reviewExportEntries: async (_records, ownerKind) => {
			exportReviewCalls += 1;
			return exportSelection && exportSelection.ownerKind === ownerKind
				? exportSelection
				: null;
		},
		reviewConflicts: async () => {
			conflictReviewCalls += 1;
			return conflictResolutions;
		},
		showImportReport: async (report) => {
			lastImportReport = report;
			importReportCalls += 1;
		},
	};

	registerNavigationActions(
		dispatcher,
		navigation,
		catalogs,
		selection,
		editors,
		library,
		session,
		activityLog,
		journal,
		fileIO,
	);

	const cleanups: Array<() => void> = [];
	const owner: UiLifecycleOwner = {
		register: (cleanup) => cleanups.push(cleanup),
	};
	const dispose = () => {
		for (const cleanup of cleanups.splice(0).reverse()) cleanup();
	};
	const root = document.querySelector<HTMLElement>("#root");
	assert(root, "Browser E2E root element is missing");
	root.classList.add(UI_ROOT_CLASS);
	root.setAttribute("data-esds-ui", "true");
	const renderer = new MainViewRenderer(document, owner, {
		navigation,
		catalogs,
		actions: dispatcher,
		editors,
		selection,
		library,
		getActionContext: (input) => ({
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
			hasDurableStorage: true,
			...(input ? { input } : {}),
		}),
	});
	renderer.render(root);

	const bottomNav = root.querySelector<HTMLElement>('nav[aria-label="Основная навигация"]');
	assert(bottomNav, "Accessible bottom navigation is missing");
	const navButtons = Array.from(bottomNav.querySelectorAll<HTMLButtonElement>("button"));
	assert(navButtons.length === 5, `Expected 5 bottom-nav buttons, got ${navButtons.length}`);
	assert(
		navButtons.every((button) => button.textContent?.trim().length),
		"Every bottom-nav button must have a visible accessible name",
	);
	checks.bottomNavigationHasAccessibleNames = true;

	const paletteTab = bottomNav.querySelector<HTMLButtonElement>('[data-esds-nav-tab="palettes"]');
	assert(paletteTab, "Palette tab is missing");
	paletteTab.focus();
	assert(document.activeElement === paletteTab, "Palette tab cannot receive keyboard focus");
	paletteTab.click();
	await waitFor(
		() =>
			navigation.getState().libraryKind === "palette" &&
			root.querySelector(`[data-esds-item-id="${recordId}"]`) !== null,
		"Palette tab did not render the seeded record",
	);
	checks.paletteTabOpensRealCatalog = true;
	const paletteRenderedNav = root.querySelector<HTMLElement>(
		'nav[aria-label="Основная навигация"]',
	);
	assert(paletteRenderedNav, "Palette navigation was not re-rendered");
	const activePaletteTab = paletteRenderedNav.querySelector<HTMLButtonElement>(
		'[data-esds-nav-tab="palettes"]',
	);
	assert(
		activePaletteTab?.getAttribute("aria-current") === "page",
		"Rendered Palette tab is missing aria-current=page",
	);
	checks.paletteTabHasAriaCurrent = true;
	checks.paletteCurrentItemCount = assertSingleCurrentNavigationItem(root);

	const card = root.querySelector<HTMLElement>(`[data-esds-item-id="${recordId}"]`);
	assert(card, "Rendered Palette card is missing");
	card.click();
	await waitFor(
		() =>
			navigation.getState().destination === "details-preview" &&
			Array.from(root.querySelectorAll<HTMLButtonElement>("button")).some((button) =>
				button.textContent?.includes("В избранное"),
			),
		"Clicking a real catalog card did not render its details preview",
	);
	checks.catalogCardClickOpensDetails = true;

	const favoriteButton = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
		(button) => button.textContent?.includes("В избранное"),
	);
	assert(favoriteButton, "Favorite action button is missing");
	favoriteButton.click();
	await waitFor(
		() =>
			library.get("palette", recordId)?.kind === "palette" &&
			library.get("palette", recordId)?.favorite === true,
		"Favorite action did not update the in-memory library",
	);
	checks.favoriteActionUpdatesRepository = true;

	const durableReadback = await session.reloadFromHost();
	assert(durableReadback.ok, `Authoritative reload failed: ${durableReadback.message}`);
	const reloaded = library.get("palette", recordId);
	assert(
		reloaded?.kind === "palette" && reloaded.favorite,
		"Favorite flag did not survive durable readback",
	);
	checks.favoriteSurvivesAuthoritativeReadback = true;

	const currentBottomNav = root.querySelector<HTMLElement>(
		'nav[aria-label="Основная навигация"]',
	);
	assert(currentBottomNav, "Bottom navigation disappeared after Details Preview");
	const favoritesTab = currentBottomNav.querySelector<HTMLButtonElement>(
		'[data-esds-nav-tab="favorites"]',
	);
	assert(favoritesTab, "Favorites tab is missing");
	favoritesTab.focus();
	assert(document.activeElement === favoritesTab, "Favorites tab cannot receive focus");
	favoritesTab.click();
	await waitFor(
		() =>
			navigation.getState().destination === "favorites" &&
			root.querySelector(`[data-esds-item-id="${recordId}"]`) !== null,
		"Favorite record was not projected into the Favorites view",
	);
	checks.favoritesTabShowsPersistedRecord = true;
	const favoritesRenderedNav = root.querySelector<HTMLElement>(
		'nav[aria-label="Основная навигация"]',
	);
	assert(favoritesRenderedNav, "Favorites navigation was not re-rendered");
	const activeFavoritesTab = favoritesRenderedNav.querySelector<HTMLButtonElement>(
		'[data-esds-nav-tab="favorites"]',
	);
	assert(
		activeFavoritesTab?.getAttribute("aria-current") === "page",
		"Rendered Favorites tab is missing aria-current=page",
	);
	checks.activeNavigationTab = activeFavoritesTab.getAttribute("aria-current") ?? "missing";
	checks.favoritesCurrentItemCount = assertSingleCurrentNavigationItem(root);

	const favoritesBottomNav = root.querySelector<HTMLElement>(
		'nav[aria-label="Основная навигация"]',
	);
	assert(favoritesBottomNav, "Bottom navigation disappeared after Favorites");
	const backgroundTab = favoritesBottomNav.querySelector<HTMLButtonElement>(
		'[data-esds-nav-tab="backgrounds"]',
	);
	assert(backgroundTab, "Background tab is missing");
	backgroundTab.focus();
	assert(
		document.activeElement === backgroundTab,
		"Background tab cannot receive keyboard focus",
	);
	backgroundTab.click();
	await waitFor(
		() =>
			navigation.getState().destination === "background-library" &&
			root.querySelector(
				'nav[aria-label="Основная навигация"] [data-esds-nav-tab="backgrounds"][aria-current="page"]',
			) !== null,
		"Background tab did not open Background Library",
	);
	checks.backgroundTabOpensBackgroundLibrary = true;
	const backgroundsRenderedNav = root.querySelector<HTMLElement>(
		'nav[aria-label="Основная навигация"]',
	);
	assert(backgroundsRenderedNav, "Background navigation was not re-rendered");
	const activeBackgroundTab = backgroundsRenderedNav.querySelector<HTMLButtonElement>(
		'[data-esds-nav-tab="backgrounds"]',
	);
	assert(
		activeBackgroundTab?.getAttribute("aria-current") === "page",
		"Rendered Background tab is missing aria-current=page",
	);
	checks.backgroundTabHasAriaCurrent = true;
	checks.backgroundCurrentItemCount = assertSingleCurrentNavigationItem(root);

	// Real browser confirmation flow: cancellation must be non-mutating and restore focus.
	const trashFixture = library.createPalette({ name: "Chromium trash confirmation fixture" });
	assert(trashFixture.ok && trashFixture.value, "Trash fixture could not be created");
	const trashId = trashFixture.value.id;
	const movedToTrash = library.trash("palette", trashId, trashFixture.value.revision);
	assert(movedToTrash.ok, `Trash fixture could not be moved to Trash: ${movedToTrash.message}`);
	const trashFixtureSave = await session.afterMutation();
	assert(trashFixtureSave.ok, `Trash fixture persistence failed: ${trashFixtureSave.message}`);
	checks.trashFixtureDurablyStored = true;

	const menuTab = root.querySelector<HTMLButtonElement>('[data-esds-nav-tab="menu"]');
	assert(menuTab, "Menu navigation tab is missing");
	menuTab.click();
	await waitFor(
		() => navigation.getState().destination === "settings-help",
		"Menu tab did not open settings/help",
	);
	const openTrashButton = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
		(button) => button.textContent?.toLowerCase().includes("корзина"),
	);
	assert(openTrashButton, "Trash menu action is missing");
	openTrashButton.click();
	const trashEntry = library.listTrash().find((entry) => entry.recordId === trashId);
	assert(trashEntry, "Trashed fixture is missing from the repository");
	const trashEntrySelector = `[data-esds-trash-entry="${trashEntry.id}"]`;
	await waitFor(
		() =>
			navigation.getState().destination === "trash" &&
			root.querySelector(trashEntrySelector) !== null,
		"Trash screen did not render the trashed fixture",
	);
	checks.trashEntryRenderedInRealDom = true;

	const deleteButtonId = `esds-trash-delete-${trashEntry.id}`;
	const deleteButton = root.querySelector<HTMLButtonElement>(`#${deleteButtonId}`);
	assert(deleteButton, "Permanent-delete trigger is missing");
	deleteButton.click();
	const confirmationSelector = `[data-esds-trash-confirm="${trashEntry.id}"]`;
	await waitFor(
		() => root.querySelector(confirmationSelector) !== null,
		"Permanent-delete confirmation did not render",
	);
	assert(
		library.listTrash().some((entry) => entry.id === trashEntry.id),
		"Opening the confirmation unexpectedly mutated Trash",
	);
	checks.deleteRequiresVisibleConfirmation = true;
	const confirmDeleteId = `esds-trash-confirm-delete-${trashEntry.id}`;
	assert(
		document.activeElement?.id === confirmDeleteId,
		"Opening confirmation did not move keyboard focus to the confirm control",
	);
	checks.deleteConfirmationReceivesFocus = true;

	const cancelDelete = root.querySelector<HTMLButtonElement>(
		`#esds-trash-cancel-delete-${trashEntry.id}`,
	);
	assert(cancelDelete, "Permanent-delete cancel control is missing");
	cancelDelete.click();
	await waitFor(
		() => root.querySelector(confirmationSelector) === null,
		"Cancel did not close the permanent-delete confirmation",
	);
	assert(
		library.listTrash().some((entry) => entry.id === trashEntry.id),
		"Cancel unexpectedly deleted the trashed record",
	);
	assert(
		document.activeElement?.id === deleteButtonId,
		"Cancel did not restore focus to the original delete trigger",
	);
	checks.deleteCancelPreservesDataAndRestoresFocus = true;

	const reopenedDeleteButton = root.querySelector<HTMLButtonElement>(`#${deleteButtonId}`);
	assert(reopenedDeleteButton, "Delete trigger disappeared after cancellation");
	reopenedDeleteButton.click();
	await waitFor(
		() => root.querySelector(confirmationSelector) !== null,
		"Permanent-delete confirmation did not reopen",
	);
	const confirmDelete = root.querySelector<HTMLButtonElement>(`#${confirmDeleteId}`);
	assert(confirmDelete, "Permanent-delete confirm control is missing");
	confirmDelete.click();
	await waitFor(
		() => !library.listTrash().some((entry) => entry.id === trashEntry.id),
		"Confirmed permanent delete did not remove the Trash entry",
	);
	checks.confirmedDeleteMutatesRepository = true;
	const deleteFeedback = root.querySelector<HTMLElement>('[role="status"]');
	assert(
		deleteFeedback?.textContent?.trim().length,
		"Confirmed delete did not render an announced status message",
	);
	checks.deleteFeedbackAnnounced = true;
	const deleteReadback = await session.reloadFromHost();
	assert(deleteReadback.ok, `Permanent-delete readback failed: ${deleteReadback.message}`);
	assert(
		library.get("palette", trashId) === null,
		"Deleted Palette reappeared after authoritative readback",
	);
	checks.permanentDeleteSurvivesAuthoritativeReadback = true;

	const openTrashFromMenu = async (): Promise<void> => {
		const menu = root.querySelector<HTMLButtonElement>('[data-esds-nav-tab="menu"]');
		assert(menu, "Menu tab is missing while opening Trash");
		menu.click();
		await waitFor(
			() =>
				navigation.getState().destination === "settings-help" &&
				Array.from(root.querySelectorAll<HTMLButtonElement>("button")).some((button) =>
					button.textContent?.toLowerCase().includes("корзина"),
				),
			"Menu tab did not render the Trash action",
		);
		const openTrash = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
			(button) => button.textContent?.toLowerCase().includes("корзина"),
		);
		assert(openTrash, "Trash menu action is missing");
		openTrash.click();
		const expectedEntryIds = library.listTrash().map((entry) => entry.id);
		await waitFor(
			() =>
				navigation.getState().destination === "trash" &&
				expectedEntryIds.every(
					(id) => root.querySelector(`[data-esds-trash-entry="${id}"]`) !== null,
				),
			"Trash screen did not render its current entries",
		);
	};

	// Restore must finish durable persistence before the UI reports success.
	const restoreFixture = library.createPalette({ name: "Chromium Trash restore fixture" });
	assert(restoreFixture.ok && restoreFixture.value, "Trash restore fixture could not be created");
	const restoreId = restoreFixture.value.id;
	const movedRestoreFixture = library.trash("palette", restoreId, restoreFixture.value.revision);
	assert(movedRestoreFixture.ok, "Trash restore fixture could not be trashed");
	const restoreFixtureSave = await session.afterMutation();
	assert(
		restoreFixtureSave.ok,
		`Trash restore fixture save failed: ${restoreFixtureSave.message}`,
	);
	await openTrashFromMenu();
	const restoreEntry = library.listTrash().find((entry) => entry.recordId === restoreId);
	assert(restoreEntry, "Trash restore entry is missing");
	const restoreButton = root.querySelector<HTMLButtonElement>(
		`#esds-trash-restore-${restoreEntry.id}`,
	);
	assert(restoreButton, "Restore button is missing");
	storage.holdNextSave = true;
	const feedbackBeforeRestoreCommit =
		root.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "";
	restoreButton.click();
	try {
		await waitFor(() => storage.savePending, "Trash Restore did not start its persistent save");
		await new Promise<void>((resolve) => window.setTimeout(resolve, 60));
		const feedbackDuringRestoreSave =
			root.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "";
		assert(
			feedbackDuringRestoreSave === feedbackBeforeRestoreCommit,
			"Trash Restore reported success before persistent storage finished",
		);
		checks.trashRestoreWaitsForDurableCommit = true;
	} finally {
		storage.releasePendingSave?.();
	}
	await waitFor(
		() =>
			!library.listTrash().some((entry) => entry.recordId === restoreId) &&
			library.get("palette", restoreId) !== null &&
			root
				.querySelector<HTMLElement>('[role="status"]')
				?.textContent?.includes("Restored from trash") === true,
		"Restore button did not complete and announce the committed restore",
	);
	checks.trashRestoreUpdatesRepository = true;
	const restoreFeedback = root.querySelector<HTMLElement>('[role="status"]');
	assert(
		restoreFeedback?.textContent?.includes("Restored from trash"),
		"Restore success feedback was not shown",
	);
	checks.trashRestoreFeedbackAnnounced = true;
	const restoreReadback = await session.reloadFromHost();
	assert(restoreReadback.ok, `Trash restore readback failed: ${restoreReadback.message}`);
	assert(
		library.get("palette", restoreId) !== null &&
			!library.listTrash().some((entry) => entry.recordId === restoreId),
		"Restored item did not survive authoritative readback",
	);
	checks.trashRestoreSurvivesAuthoritativeReadback = true;

	// Empty Trash: Cancel is non-mutating and restores focus to its trigger.
	const emptyPalette = library.createPalette({ name: "Chromium Empty Trash Palette fixture" });
	const emptyBackground = library.createBackground({
		name: "Chromium Empty Trash Background fixture",
		baseColor: "#ffffff",
	});
	assert(
		emptyPalette.ok && emptyPalette.value,
		"Empty Trash Palette fixture could not be created",
	);
	assert(
		emptyBackground.ok && emptyBackground.value,
		"Empty Trash Background fixture could not be created",
	);
	const emptyPaletteTrash = library.trash(
		"palette",
		emptyPalette.value.id,
		emptyPalette.value.revision,
	);
	const emptyBackgroundTrash = library.trash(
		"background",
		emptyBackground.value.id,
		emptyBackground.value.revision,
	);
	assert(
		emptyPaletteTrash.ok && emptyBackgroundTrash.ok,
		"Empty Trash fixtures could not be trashed",
	);
	const emptyFixturesSave = await session.afterMutation();
	assert(emptyFixturesSave.ok, `Empty Trash fixture save failed: ${emptyFixturesSave.message}`);
	await openTrashFromMenu();
	const emptyTrigger = root.querySelector<HTMLButtonElement>("#esds-trash-empty");
	assert(emptyTrigger, "Empty Trash trigger is missing");
	emptyTrigger.click();
	const emptyConfirmSelector = '[data-esds-trash-empty-confirm="true"]';
	await waitFor(
		() => root.querySelector(emptyConfirmSelector) !== null,
		"Empty Trash confirmation panel did not render",
	);
	assert(
		library.listTrash().length === 2,
		"Opening Empty Trash confirmation mutated the repository",
	);
	checks.emptyTrashRequiresVisibleConfirmation = true;
	const cancelEmpty = root.querySelector<HTMLButtonElement>("#esds-trash-empty-cancel");
	assert(cancelEmpty, "Empty Trash Cancel button is missing");
	cancelEmpty.click();
	await waitFor(
		() => root.querySelector(emptyConfirmSelector) === null,
		"Empty Trash Cancel did not close the confirmation",
	);
	assert(library.listTrash().length === 2, "Empty Trash Cancel unexpectedly removed records");
	assert(
		document.activeElement?.id === "esds-trash-empty",
		"Empty Trash Cancel did not restore focus to the original trigger",
	);
	checks.emptyTrashCancelPreservesDataAndRestoresFocus = true;

	const reopenEmptyTrigger = root.querySelector<HTMLButtonElement>("#esds-trash-empty");
	assert(reopenEmptyTrigger, "Empty Trash trigger disappeared after Cancel");
	reopenEmptyTrigger.click();
	await waitFor(
		() => root.querySelector(emptyConfirmSelector) !== null,
		"Empty Trash confirmation did not reopen",
	);
	const confirmEmpty = root.querySelector<HTMLButtonElement>("#esds-trash-confirm-empty");
	assert(confirmEmpty, "Empty Trash Confirm button is missing");
	storage.holdNextSave = true;
	const feedbackBeforeEmptyCommit =
		root.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "";
	confirmEmpty.click();
	try {
		await waitFor(() => storage.savePending, "Empty Trash did not start its persistent save");
		await new Promise<void>((resolve) => window.setTimeout(resolve, 60));
		const feedbackDuringSave =
			root.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "";
		assert(
			feedbackDuringSave === feedbackBeforeEmptyCommit,
			"Empty Trash reported completion before persistent storage finished",
		);
		assert(
			storage.data !== null,
			"Previous durable storage snapshot disappeared before the Empty Trash commit",
		);
		checks.emptyTrashWaitsForDurableCommit = true;
	} finally {
		storage.releasePendingSave?.();
	}
	await waitFor(
		() =>
			library.listTrash().length === 0 &&
			root
				.querySelector<HTMLElement>('[role="status"]')
				?.textContent?.includes("Trash emptied") === true,
		"Empty Trash did not finish and announce its committed result",
	);
	checks.emptyTrashFeedbackAnnouncedAfterCommit = true;
	assert(
		library.get("palette", emptyPalette.value.id) === null &&
			library.get("background", emptyBackground.value.id) === null,
		"Empty Trash did not permanently remove all selected fixtures",
	);
	const emptyTrashReadback = await session.reloadFromHost();
	assert(emptyTrashReadback.ok, `Empty Trash readback failed: ${emptyTrashReadback.message}`);
	assert(
		library.listTrash().length === 0 &&
			library.get("palette", emptyPalette.value.id) === null &&
			library.get("background", emptyBackground.value.id) === null,
		"Empty Trash result did not survive authoritative readback",
	);
	checks.emptyTrashSurvivesAuthoritativeReadback = true;

	// ZIP Import is exercised through visible Settings actions and the real dispatcher.
	const statusText = (): string =>
		root.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "";
	const findButton = (label: string): HTMLButtonElement => {
		const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find((item) =>
			item.textContent?.trim().includes(label),
		);
		assert(button, "Visible button is missing: " + label);
		return button;
	};
	const openSettingsMenu = async (): Promise<void> => {
		const menu = root.querySelector<HTMLButtonElement>('[data-esds-nav-tab="menu"]');
		assert(menu, "Settings menu tab is missing");
		menu.click();
		await waitFor(
			() =>
				navigation.getState().destination === "settings-help" &&
				Array.from(root.querySelectorAll<HTMLButtonElement>("button")).some((button) =>
					button.textContent?.includes("Импорт палитр (ZIP)"),
				),
			"Settings menu did not render ZIP actions",
		);
	};
	const importCountBefore = library.list("palette").length;
	await openSettingsMenu();
	nextPickedBytes = null;
	const pickerCountBefore = pickerCalls;
	findButton("Импорт палитр (ZIP)").click();
	await waitFor(
		() => pickerCalls === pickerCountBefore + 1 && statusText().includes("Import cancelled"),
		"ZIP picker cancellation was not reported",
	);
	assert(
		library.list("palette").length === importCountBefore,
		"Picker cancellation mutated the library",
	);
	checks.zipImportPickerCancelIsNonMutating = true;

	// Cancelling the merge/replace decision must stop before selection, conflicts or persistence.
	nextPickedBytes = importArchive.bytes;
	nextImportMode = null;
	const modeCallsBeforeCancel = importModeCalls;
	const entryCallsBeforeModeCancel = entryReviewCalls;
	const conflictCallsBeforeModeCancel = conflictReviewCalls;
	const importCountBeforeModeCancel = library.list("palette").length;
	findButton("Импорт палитр (ZIP)").click();
	await waitFor(
		() =>
			importModeCalls === modeCallsBeforeCancel + 1 &&
			statusText().includes("Import cancelled"),
		"Import-mode cancellation was not reported",
	);
	assert(
		entryReviewCalls === entryCallsBeforeModeCancel &&
			conflictReviewCalls === conflictCallsBeforeModeCancel,
		"Import continued into selection or conflict review after mode cancellation",
	);
	assert(
		library.list("palette").length === importCountBeforeModeCancel &&
			library.get("palette", importSelectedId) === null &&
			library.get("palette", importOmittedId) === null,
		"Import-mode cancellation mutated the library",
	);
	checks.zipImportModeCancelStopsBeforeSelectionAndPreservesData = true;
	checks.zipImportAlwaysReviewsNestedArchiveContainer = nestedArchiveReviewCalls > 0;
	assert(
		checks.zipImportAlwaysReviewsNestedArchiveContainer === true,
		"ZIP import bypassed nested-archive inspection",
	);
	nextImportMode = "merge";

	nextPickedBytes = importArchive.bytes;
	cancelEntrySelection = true;
	const entryCallsBefore = entryReviewCalls;
	findButton("Импорт палитр (ZIP)").click();
	await waitFor(
		() =>
			entryReviewCalls === entryCallsBefore + 1 && statusText().includes("Import cancelled"),
		"ZIP entry-selection cancellation was not reported",
	);
	assert(
		library.get("palette", importSelectedId) === null &&
			library.get("palette", importOmittedId) === null,
		"Cancelled ZIP entry selection changed library data",
	);
	checks.zipImportEntrySelectionCancelIsNonMutating = true;

	nextPickedBytes = importArchive.bytes;
	cancelEntrySelection = false;
	selectedImportKeys = ["palette:" + recordId, "palette:" + importSelectedId];
	conflictResolutions = { ["palette:" + recordId]: "skip" };
	const conflictsBefore = conflictReviewCalls;
	const reportsBefore = importReportCalls;
	findButton("Импорт палитр (ZIP)").click();
	await waitFor(
		() =>
			conflictReviewCalls === conflictsBefore + 1 &&
			importReportCalls === reportsBefore + 1 &&
			statusText().includes("Import committed"),
		"ZIP import did not resolve conflicts, commit and report its result",
	);
	assert(
		library.get("palette", recordId)?.name === "Chromium browser E2E palette" &&
			library.get("palette", importSelectedId)?.name === "Chromium ZIP selected palette" &&
			library.get("palette", importOmittedId) === null,
		"ZIP import did not honor conflict skip and explicit entry selection",
	);
	const completedImportReport = lastImportReport as ImportReport | null;
	assert(completedImportReport !== null, "ZIP import report was not captured");
	assert(
		completedImportReport.imported === 1,
		"ZIP import report has an unexpected imported count",
	);
	assert(
		completedImportReport.skipped >= 1,
		"ZIP import report did not record the skipped conflict",
	);
	checks.zipImportSelectionAndConflictResolution = true;
	const importReadback = await session.reloadFromHost();
	assert(
		importReadback.ok,
		"ZIP import authoritative readback failed: " + importReadback.message,
	);
	assert(
		library.get("palette", importSelectedId)?.name === "Chromium ZIP selected palette" &&
			library.get("palette", importOmittedId) === null &&
			library.get("palette", recordId)?.name === "Chromium browser E2E palette",
		"ZIP import selection/conflict result did not survive authoritative readback",
	);
	checks.zipImportSurvivesAuthoritativeReadback = true;

	// Background-scoped import receives a mixed archive but must select and commit only Background rows.
	const scopedBackgroundFixture = await createMixedImportFixture("Chromium Scoped Background");
	const paletteIdsBeforeBackgroundImport = new Set(
		library.list("palette").map((record) => record.id),
	);
	nextPickedBytes = scopedBackgroundFixture.bytes;
	nextImportMode = "merge";
	selectedImportKeys = null;
	conflictResolutions = {};
	const backgroundEntryCallsBefore = entryReviewCalls;
	const backgroundReportsBefore = importReportCalls;
	findButton("Импорт фонов (ZIP)").click();
	await waitFor(
		() =>
			entryReviewCalls === backgroundEntryCallsBefore + 1 &&
			importReportCalls === backgroundReportsBefore + 1 &&
			statusText().includes("Import committed"),
		"Background-scoped ZIP import did not complete through the visible Settings action",
	);
	assert(
		lastEntryReviewKeys.includes("background:" + scopedBackgroundFixture.backgroundId) &&
			lastEntryReviewKeys.includes(
				"category:" + scopedBackgroundFixture.backgroundCategoryId,
			) &&
			!lastEntryReviewKeys.includes("palette:" + scopedBackgroundFixture.paletteId) &&
			!lastEntryReviewKeys.includes("category:" + scopedBackgroundFixture.paletteCategoryId),
		"Background import selection exposed Palette records or omitted Background dependencies",
	);
	const scopedBackgroundCategory = library.get(
		"category",
		scopedBackgroundFixture.backgroundCategoryId,
	);
	assert(
		library.get("background", scopedBackgroundFixture.backgroundId)?.categoryId ===
			scopedBackgroundFixture.backgroundCategoryId &&
			scopedBackgroundCategory?.kind === "category" &&
			scopedBackgroundCategory.ownerKind === "background",
		"Background-scoped import did not preserve its typed category relationship",
	);
	assert(
		library.get("palette", scopedBackgroundFixture.paletteId) === null &&
			[...paletteIdsBeforeBackgroundImport].every(
				(id) => library.get("palette", id) !== null,
			),
		"Background-scoped import changed Palette inventory",
	);
	checks.zipBackgroundScopedImportIgnoresPalette = true;
	const backgroundImportReadback = await session.reloadFromHost();
	assert(backgroundImportReadback.ok, "Background-scoped ZIP readback failed");
	assert(
		library.get("background", scopedBackgroundFixture.backgroundId)?.categoryId ===
			scopedBackgroundFixture.backgroundCategoryId &&
			library.get("palette", scopedBackgroundFixture.paletteId) === null &&
			[...paletteIdsBeforeBackgroundImport].every(
				(id) => library.get("palette", id) !== null,
			),
		"Background-scoped import isolation did not survive authoritative readback",
	);
	checks.zipBackgroundScopedImportSurvivesReadback = true;

	// A mixed Bundle action must import both record families and their separately typed categories.
	const bundleFixture = await createMixedImportFixture("Chromium Full Bundle");
	nextPickedBytes = bundleFixture.bytes;
	nextImportMode = "merge";
	selectedImportKeys = null;
	conflictResolutions = {};
	const bundleEntryCallsBefore = entryReviewCalls;
	const bundleReportsBefore = importReportCalls;
	findButton("Импорт полного пакета (ZIP)").click();
	await waitFor(
		() =>
			entryReviewCalls === bundleEntryCallsBefore + 1 &&
			importReportCalls === bundleReportsBefore + 1 &&
			statusText().includes("Import committed"),
		"Full Bundle ZIP import did not complete through the visible Settings action",
	);
	assert(
		lastEntryReviewKeys.includes("palette:" + bundleFixture.paletteId) &&
			lastEntryReviewKeys.includes("background:" + bundleFixture.backgroundId) &&
			lastEntryReviewKeys.includes("category:" + bundleFixture.paletteCategoryId) &&
			lastEntryReviewKeys.includes("category:" + bundleFixture.backgroundCategoryId),
		"Full Bundle selection omitted one record family or its typed categories",
	);
	const bundlePaletteCategory = library.get("category", bundleFixture.paletteCategoryId);
	const bundleBackgroundCategory = library.get("category", bundleFixture.backgroundCategoryId);
	assert(
		library.get("palette", bundleFixture.paletteId)?.categoryId ===
			bundleFixture.paletteCategoryId &&
			library.get("background", bundleFixture.backgroundId)?.categoryId ===
				bundleFixture.backgroundCategoryId &&
			bundlePaletteCategory?.kind === "category" &&
			bundlePaletteCategory.ownerKind === "palette" &&
			bundleBackgroundCategory?.kind === "category" &&
			bundleBackgroundCategory.ownerKind === "background",
		"Full Bundle import did not preserve Palette/Background category ownership",
	);
	checks.zipBundleImportIncludesPaletteAndBackground = true;
	const bundleImportReadback = await session.reloadFromHost();
	assert(bundleImportReadback.ok, "Full Bundle ZIP readback failed");
	assert(
		library.get("palette", bundleFixture.paletteId)?.categoryId ===
			bundleFixture.paletteCategoryId &&
			library.get("background", bundleFixture.backgroundId)?.categoryId ===
				bundleFixture.backgroundCategoryId,
		"Full Bundle result did not survive authoritative reload/readback",
	);
	checks.zipBundleImportSurvivesReadback = true;

	// Background Replace must replace only Background inventory, preserving every Palette record.
	const staleBackgroundCategory = library.createCategory({
		name: "Chromium Replace stale Background category",
		ownerKind: "background",
	});
	assert(
		staleBackgroundCategory.ok && staleBackgroundCategory.value,
		"Stale Background category fixture failed",
	);
	const staleBackground = library.createBackground({
		name: "Chromium Replace stale Background",
		categoryId: staleBackgroundCategory.value.id,
		baseColor: "#654321",
	});
	assert(staleBackground.ok && staleBackground.value, "Stale Background fixture failed");
	const staleBackgroundSave = await session.afterMutation();
	assert(
		staleBackgroundSave.ok,
		`Stale Background fixture save failed: ${staleBackgroundSave.message}`,
	);
	const paletteIdsBeforeBackgroundReplace = new Set(
		library.list("palette").map((record) => record.id),
	);
	const replacementFixture = await createMixedImportFixture("Chromium Scoped Background Replace");
	nextPickedBytes = replacementFixture.bytes;
	nextImportMode = "replace";
	selectedImportKeys = null;
	const replaceEntryCallsBefore = entryReviewCalls;
	const replaceReportsBefore = importReportCalls;
	findButton("Импорт фонов (ZIP)").click();
	await waitFor(
		() =>
			importReportCalls === replaceReportsBefore + 1 &&
			statusText().includes("Import committed"),
		"Background Replace ZIP import did not complete",
	);
	assert(
		entryReviewCalls === replaceEntryCallsBefore,
		"Background Replace unexpectedly opened Merge-only entry selection",
	);
	assert(
		library.get("background", staleBackground.value.id) === null &&
			library.get("background", replacementFixture.backgroundId)?.categoryId ===
				replacementFixture.backgroundCategoryId &&
			library.get("palette", replacementFixture.paletteId) === null &&
			[...paletteIdsBeforeBackgroundReplace].every(
				(id) => library.get("palette", id) !== null,
			),
		"Background Replace did not replace only Background records and preserve Palette inventory",
	);
	checks.zipBackgroundReplaceIsScoped = true;
	const backgroundReplaceReadback = await session.reloadFromHost();
	assert(backgroundReplaceReadback.ok, "Background Replace authoritative readback failed");
	assert(
		library.get("background", staleBackground.value.id) === null &&
			library.get("background", replacementFixture.backgroundId)?.categoryId ===
				replacementFixture.backgroundCategoryId &&
			[...paletteIdsBeforeBackgroundReplace].every(
				(id) => library.get("palette", id) !== null,
			),
		"Background Replace isolation did not survive authoritative readback",
	);
	checks.zipBackgroundReplaceSurvivesReadback = true;
	nextImportMode = "merge";

	// Export selection Cancel must not save a file; a reviewed selection must produce a valid ZIP.
	const paletteNav = root.querySelector<HTMLButtonElement>('[data-esds-nav-tab="palettes"]');
	assert(paletteNav, "Palette tab is missing before export");
	paletteNav.click();
	await waitFor(
		() => navigation.getState().destination === "palette-library",
		"Palette library did not reopen before export",
	);
	await openSettingsMenu();
	savedArchive = null;
	exportSelection = null;
	const exportReviewsBeforeCancel = exportReviewCalls;
	findButton("Экспорт ZIP").click();
	await waitFor(
		() =>
			exportReviewCalls === exportReviewsBeforeCancel + 1 &&
			statusText().includes("Export cancelled"),
		"Export selection cancellation was not reported",
	);
	assert(savedArchive === null, "Cancelled ZIP export unexpectedly saved a file");
	checks.zipExportCancelDoesNotSave = true;

	exportSelection = { ownerKind: "palette", selectedKeys: ["palette:" + recordId] };
	findButton("Экспорт ZIP").click();
	await waitFor(
		() => savedArchive !== null && statusText().includes("ZIP download requested"),
		"Reviewed ZIP export did not produce a save result",
	);
	const exportBytes = savedArchive as Uint8Array | null;
	assert(exportBytes !== null, "ZIP export reported success without bytes");
	const exportName = savedFilename as string | null;
	assert(exportName !== null && exportName.endsWith(".zip"), "ZIP export filename is invalid");
	const exportedArchive = await decodeLibraryZip(exportBytes);
	assert(exportedArchive.ok, "Saved ZIP export could not be decoded");
	assert(
		exportedArchive.value.records.some(
			(record) => record.kind === "palette" && record.id === recordId,
		) &&
			!exportedArchive.value.records.some(
				(record) => record.kind === "palette" && record.id === importSelectedId,
			),
		"ZIP export did not honor the reviewed selection",
	);
	checks.zipExportSaveContainsReviewedRecords = true;

	// Backup creation must wait for its durable write before success feedback.
	await openSettingsMenu();
	const backupButton = findButton("Создать резервную копию");
	storage.holdNextSave = true;
	const feedbackBeforeBackup = statusText();
	backupButton.click();
	try {
		await waitFor(() => storage.savePending, "Backup creation did not start a durable save");
		assert(
			statusText() === feedbackBeforeBackup,
			"Backup creation announced success before its durable write completed",
		);
		checks.backupCreateWaitsForDurableCommit = true;
	} finally {
		storage.releasePendingSave?.();
	}
	await waitFor(
		() => statusText().includes("Backup created"),
		"Backup creation did not announce its committed result",
	);
	assert(session.getLastBackup() !== null, "Created backup was not retained in the session");
	const backupReadback = await session.reloadFromHost();
	assert(
		backupReadback.ok && session.getLastBackup() !== null,
		"Created backup did not survive authoritative readback",
	);
	checks.backupCreateSurvivesAuthoritativeReadback = true;

	const afterBackup = library.createPalette({ name: "Chromium post-backup palette" });
	assert(afterBackup.ok && afterBackup.value, "Post-backup fixture could not be created");
	const afterBackupSave = await session.afterMutation();
	assert(afterBackupSave.ok, "Post-backup fixture could not be durably stored");
	await openSettingsMenu();
	findButton("Проверить восстановление").click();
	const backupConfirmSelector = '[data-esds-backup-restore-confirm="true"]';
	await waitFor(
		() => root.querySelector(backupConfirmSelector) !== null,
		"Backup restore preview did not open its confirmation panel",
	);
	assert(
		library.get("palette", afterBackup.value.id) !== null,
		"Backup restore preview mutated live library data",
	);
	const backupCancel = root.querySelector(backupConfirmSelector);
	assert(backupCancel, "Backup restore confirmation panel is missing");
	const backupCancelButton = Array.from(
		backupCancel.querySelectorAll<HTMLButtonElement>("button"),
	).find((button) => button.textContent?.includes("Отмена"));
	assert(backupCancelButton, "Backup restore Cancel control is missing");
	backupCancelButton.click();
	await waitFor(
		() => root.querySelector(backupConfirmSelector) === null,
		"Backup restore Cancel did not close the confirmation",
	);
	assert(
		library.get("palette", afterBackup.value.id) !== null,
		"Cancelling backup restore changed live library data",
	);
	checks.backupRestoreCancelPreservesCurrentLibrary = true;

	findButton("Проверить восстановление").click();
	await waitFor(
		() => root.querySelector(backupConfirmSelector) !== null,
		"Backup restore confirmation did not reopen",
	);
	const confirmPanel = root.querySelector(backupConfirmSelector);
	assert(confirmPanel, "Backup restore confirmation panel disappeared");
	const confirmBackupRestore = Array.from(
		confirmPanel.querySelectorAll<HTMLButtonElement>("button"),
	).find((button) => button.textContent?.includes("Подтвердить восстановление"));
	assert(confirmBackupRestore, "Backup restore Confirm control is missing");
	storage.holdNextSave = true;
	const feedbackBeforeRestore = statusText();
	confirmBackupRestore.click();
	try {
		await waitFor(
			() => storage.savePending,
			"Backup restore did not start its recovery-point save",
		);
		assert(
			statusText() === feedbackBeforeRestore,
			"Backup restore announced completion before durable persistence",
		);
		checks.backupRestoreWaitsForDurableCommit = true;
	} finally {
		storage.releasePendingSave?.();
	}
	await waitFor(
		() => statusText().includes("Backup restored"),
		"Confirmed backup restore did not announce its committed result",
	);
	assert(
		library.get("palette", afterBackup.value.id) === null &&
			library.get("palette", recordId) !== null &&
			library.get("palette", importSelectedId) !== null,
		"Confirmed backup restore did not restore the expected snapshot",
	);
	checks.backupRestoreReplacesExpectedRecords = true;
	const restoredBackupReadback = await session.reloadFromHost();
	assert(restoredBackupReadback.ok, "Backup restore authoritative readback failed");
	assert(
		library.get("palette", afterBackup.value.id) === null &&
			library.get("palette", importSelectedId) !== null,
		"Backup restore result did not survive authoritative readback",
	);
	checks.backupRestoreSurvivesAuthoritativeReadback = true;

	checks.viewportWidth = window.innerWidth;
	assert(
		window.innerWidth >= 320 && window.innerWidth <= 420,
		"Browser viewport is not a mobile-sized viewport",
	);

	dispose();
	if (errors.length > 0) throw new Error(errors.join("; "));
	return { status: "passed", checks, errors };
}

window.addEventListener("error", (event) => {
	const output = document.querySelector<HTMLElement>("#browser-e2e-result");
	if (output)
		output.textContent = JSON.stringify({
			status: "failed",
			checks: {},
			errors: [event.message],
		});
});
window.addEventListener("unhandledrejection", (event) => {
	const output = document.querySelector<HTMLElement>("#browser-e2e-result");
	if (output) {
		output.textContent = JSON.stringify({
			status: "failed",
			checks: {},
			errors: [event.reason instanceof Error ? event.reason.message : String(event.reason)],
		});
	}
});

const output = document.querySelector<HTMLElement>("#browser-e2e-result");
if (output) {
	void runBrowserE2E()
		.then((result) => {
			output.textContent = JSON.stringify(result);
			document.documentElement.setAttribute("data-browser-e2e", result.status);
		})
		.catch((error: unknown) => {
			const result: BrowserE2EResult = {
				status: "failed",
				checks: {},
				errors: [error instanceof Error ? (error.stack ?? error.message) : String(error)],
			};
			output.textContent = JSON.stringify(result);
			document.documentElement.setAttribute("data-browser-e2e", "failed");
		});
}
