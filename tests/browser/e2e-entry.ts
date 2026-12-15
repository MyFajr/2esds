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
	const storage: { data: unknown } = { data: null };
	const host: PluginDataHost = {
		loadData: async () => storage.data,
		saveData: async (data) => {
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
