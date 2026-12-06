import { describe, expect, it, vi } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";
import type { CatalogItem } from "../../src/features/catalogs/types";
import { EditorSession } from "../../src/features/editors/editor-session";
import { MainViewRenderer } from "../../src/features/navigation/main-view-renderer";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import { SelectionModel } from "../../src/features/selection/selection-model";

type ListenerMap = Map<object, Map<string, Set<EventListener>>>;

class FakeEl {
	tagName: string;
	id = "";
	className = "";
	private ownText = "";
	disabled = false;
	required = false;
	checked = false;
	value = "";
	type = "";
	htmlFor = "";
	tabIndex = 0;
	open = false;
	isConnected = true;
	dataset: Record<string, string> = {};
	children: FakeEl[] = [];
	parent: FakeEl | null = null;
	attrs = new Map<string, string>();
	focused = false;
	private readonly listenerStore: ListenerMap;
	private readonly setActive: (el: FakeEl | null) => void;

	get textContent(): string {
		return this.ownText + this.children.map((c) => c.textContent).join("");
	}
	set textContent(value: string) {
		this.ownText = value;
		this.children = [];
	}
	constructor(tag: string, listenerStore: ListenerMap, setActive: (el: FakeEl | null) => void) {
		this.tagName = tag.toUpperCase();
		this.listenerStore = listenerStore;
		this.setActive = setActive;
	}
	setAttribute(name: string, value: string) {
		this.attrs.set(name, value);
	}
	getAttribute(name: string) {
		return this.attrs.get(name) ?? null;
	}
	append(...nodes: FakeEl[]) {
		for (const n of nodes) {
			n.parent = this;
			n.isConnected = true;
			this.children.push(n);
		}
	}
	appendChild(node: FakeEl) {
		this.append(node);
		return node;
	}
	get firstChild(): FakeEl | null {
		return this.children[0] ?? null;
	}
	removeChild(child: FakeEl): FakeEl {
		const index = this.children.indexOf(child);
		if (index >= 0) this.children.splice(index, 1);
		child.parent = null;
		return child;
	}
	contains(other: FakeEl | null): boolean {
		let cursor: FakeEl | null = other;
		while (cursor) {
			if (cursor === this) return true;
			cursor = cursor.parent;
		}
		return false;
	}
	remove() {
		this.isConnected = false;
		if (this.parent) {
			this.parent.children = this.parent.children.filter((c) => c !== this);
		}
	}
	addEventListener(type: string, listener: EventListener) {
		if (!this.listenerStore.has(this)) this.listenerStore.set(this, new Map());
		const byType = this.listenerStore.get(this)!;
		if (!byType.has(type)) byType.set(type, new Set());
		byType.get(type)!.add(listener);
	}
	removeEventListener(type: string, listener: EventListener) {
		this.listenerStore.get(this)?.get(type)?.delete(listener);
	}
	dispatch(type: string) {
		const set = this.listenerStore.get(this)?.get(type);
		if (!set) return;
		for (const l of [...set]) l({ type, target: this } as unknown as Event);
	}
	focus() {
		this.focused = true;
		this.setActive(this);
	}
	querySelector(selector: string): FakeEl | null {
		if (selector.startsWith("#")) {
			return findById(this, selector.slice(1));
		}
		return null;
	}
}

function findById(root: FakeEl, id: string): FakeEl | null {
	if (root.id === id) return root;
	for (const child of root.children) {
		const hit = findById(child, id);
		if (hit) return hit;
	}
	return null;
}

function findAll(root: FakeEl, predicate: (el: FakeEl) => boolean): FakeEl[] {
	const out: FakeEl[] = [];
	const walk = (el: FakeEl) => {
		if (predicate(el)) out.push(el);
		for (const child of el.children) walk(child);
	};
	walk(root);
	return out;
}

function findByAttr(root: FakeEl, name: string, value: string): FakeEl | null {
	return findAll(root, (el) => el.getAttribute(name) === value)[0] ?? null;
}

function buttonByLabel(root: FakeEl, label: string): FakeEl | null {
	return findAll(root, (el) => el.tagName === "BUTTON" && el.textContent === label)[0] ?? null;
}

function itemCards(root: FakeEl): FakeEl[] {
	return findAll(
		root,
		(el) => el.tagName === "ARTICLE" && Boolean(el.getAttribute("data-esds-item-id")),
	);
}

function flush(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

interface UiRuntime {
	renderer: MainViewRenderer;
	root: FakeEl;
	nav: NavigationController;
	dispatcher: ActionDispatcher;
	editors: EditorSession;
	catalogs: MemoryCatalogRepository;
	library: MemoryLibraryRepository;
	owner: { register(fn: () => void): void; dispose(): void };
	doc: { activeElement: FakeEl | null; createElement(tag: string): FakeEl };
}

function createUiRuntime(seed: CatalogItem[] = createDemoCatalogSeed()): UiRuntime {
	const listeners: ListenerMap = new Map();
	let activeElement: FakeEl | null = null;
	const setActive = (el: FakeEl | null) => {
		activeElement = el;
	};
	const doc = {
		get activeElement() {
			return activeElement;
		},
		createElement(tag: string) {
			return new FakeEl(tag, listeners, setActive);
		},
	};
	const cleanups: Array<() => void> = [];
	const owner = {
		register(fn: () => void) {
			cleanups.push(fn);
		},
		dispose() {
			while (cleanups.length) {
				cleanups.pop()?.();
			}
		},
	};
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository(seed);
	const nav = new NavigationController();
	const activityLog = new ActivityLog();
	const stored: { data: unknown } = { data: null };
	const host: PluginDataHost = {
		loadData: async () => stored.data,
		saveData: async (data: unknown) => {
			stored.data = data;
		},
	};
	const session = new LibrarySession(library, catalogs, host);
	const editors = new EditorSession();
	const selection = new SelectionModel();
	registerNavigationActions(
		dispatcher,
		nav,
		catalogs,
		selection,
		editors,
		library,
		session,
		activityLog,
	);
	const renderer = new MainViewRenderer(doc as unknown as Document, owner, {
		navigation: nav,
		catalogs,
		actions: dispatcher,
		editors,
		selection,
		getActionContext: (input) => ({
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 7,
			...(input ? { input } : {}),
		}),
		library,
	});
	const root = new FakeEl("div", listeners, setActive);
	renderer.render(root as unknown as HTMLElement);
	return { renderer, root, nav, dispatcher, editors, catalogs, library, owner, doc };
}

describe("AUD-007 view renderer behavior (Task 29 Batch 1)", () => {
	it("filter panel opens and closes through action.filter.open with visible UI", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(findByAttr(ui.root, "data-esds-filter-panel", "true")).toBeNull();

		const filtersButton = buttonByLabel(ui.root, "Filters");
		expect(filtersButton).not.toBeNull();
		filtersButton!.dispatch("click");
		await flush();

		const panel = findByAttr(ui.root, "data-esds-filter-panel", "true");
		expect(panel).not.toBeNull();
		expect(ui.root.textContent).toContain("Filter panel opened");
		expect(findById(ui.root, "esds-filter-favorites")).not.toBeNull();
		expect(findById(ui.root, "esds-filter-recents")).not.toBeNull();

		const close = buttonByLabel(ui.root, "Close filters");
		expect(close).not.toBeNull();
		close!.dispatch("click");
		await flush();

		expect(findByAttr(ui.root, "data-esds-filter-panel", "true")).toBeNull();
		expect(ui.root.textContent).toContain("Filter panel closed");
	});

	it("filter checkbox applies favoritesOnly and changes visible results", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(itemCards(ui.root).length).toBe(12);

		const favoritesButton = buttonByLabel(ui.root, "Filters")!;
		favoritesButton.dispatch("click");
		await flush();
		const favoritesCheckbox = findById(ui.root, "esds-filter-favorites")!;
		expect(favoritesCheckbox.checked).toBe(false);

		favoritesCheckbox.checked = true;
		favoritesCheckbox.dispatch("change");
		await flush();

		expect(ui.nav.getState().filterFavoritesOnly).toBe(true);
		const visible = itemCards(ui.root);
		expect(visible.length).toBe(4);
		for (const card of visible) {
			expect(card.textContent).toContain("\u2605");
		}
		const panel = findByAttr(ui.root, "data-esds-filter-panel", "true")!;
		expect(panel.getAttribute("data-esds-filter-state")).toBe(
			"favoritesOnly=true;recentsOnly=false",
		);
		const checkboxAfter = findById(ui.root, "esds-filter-favorites")!;
		expect(checkboxAfter.checked).toBe(true);
	});

	it("filter reset clears applied filters and restores the unfiltered page", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		buttonByLabel(ui.root, "Filters")!.dispatch("click");
		await flush();
		const favoritesCheckbox = findById(ui.root, "esds-filter-favorites")!;
		favoritesCheckbox.checked = true;
		favoritesCheckbox.dispatch("change");
		await flush();
		expect(itemCards(ui.root).length).toBe(4);

		buttonByLabel(ui.root, "Reset filters")!.dispatch("click");
		await flush();

		expect(ui.nav.getState().filterFavoritesOnly).toBe(false);
		expect(ui.nav.getState().filterRecentsOnly).toBe(false);
		expect(itemCards(ui.root).length).toBe(12);
		const panel = findByAttr(ui.root, "data-esds-filter-panel", "true")!;
		expect(panel.getAttribute("data-esds-filter-state")).toBe(
			"favoritesOnly=false;recentsOnly=false",
		);
	});

	it("renders the empty-result message when a filter matches nothing", async () => {
		const seed: CatalogItem[] = [
			{
				ref: { libraryKind: "palette", id: "pal-1" },
				name: "Solo Palette",
				categoryId: "default",
				updatedAt: 1,
				favorite: false,
				lastOpenedAt: null,
			},
		];
		const ui = createUiRuntime(seed);
		ui.nav.navigate("favorites", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.textContent).toContain("No items match this query.");
		expect(itemCards(ui.root).length).toBe(0);
	});

	it("validation details toggle shows real issues, then hides them", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-editor", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(findByAttr(ui.root, "data-esds-validation-details", "true")).toBeNull();

		buttonByLabel(ui.root, "Show validation details")!.dispatch("click");
		await flush();

		const details = findByAttr(ui.root, "data-esds-validation-details", "true");
		expect(details).not.toBeNull();
		expect(ui.root.textContent).toContain("PALETTE_NAME_REQUIRED");

		buttonByLabel(ui.root, "Hide validation details")!.dispatch("click");
		await flush();

		expect(findByAttr(ui.root, "data-esds-validation-details", "true")).toBeNull();
	});

	it("validation details render the empty state when the draft has no issues", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-editor", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		ui.editors.updateName("Valid name");
		ui.renderer.render(ui.root as unknown as HTMLElement);
		buttonByLabel(ui.root, "Show validation details")!.dispatch("click");
		await flush();

		const details = findByAttr(ui.root, "data-esds-validation-details", "true");
		expect(details).not.toBeNull();
		expect(ui.root.textContent).toContain("No validation issues.");
		expect(ui.root.textContent).not.toContain("PALETTE_NAME_REQUIRED");
	});

	it("preview scale select changes the real preview surface size", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-editor", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		const select = findById(ui.root, "esds-preview-scale")!;
		expect(select.tagName).toBe("SELECT");
		const options = select.children.filter((c) => c.tagName === "OPTION");
		expect(options.map((o) => o.value)).toEqual(["0.5", "0.75", "1", "1.5", "2"]);

		let surface = findByAttr(ui.root, "data-esds-preview-scale", "1")!;
		expect(surface).not.toBeNull();
		expect(surface.getAttribute("style")).toBe("width: 48px;");

		select.value = "2";
		select.dispatch("change");
		await flush();

		expect(ui.nav.getState().previewScale).toBe(2);
		surface = findByAttr(ui.root, "data-esds-preview-scale", "2")!;
		expect(surface).not.toBeNull();
		expect(surface.getAttribute("style")).toBe("width: 96px;");
		expect(ui.root.textContent).toContain("Preview scale set to 2");
	});

	it("settings-help offers diagnostics copy and reports clipboard success", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("settings-help", { libraryKind: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const copyButton = buttonByLabel(ui.root, "Copy diagnostics report");
		expect(copyButton).not.toBeNull();

		const writeText = vi.fn(async () => undefined);
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		try {
			copyButton!.dispatch("click");
			await flush();
			expect(writeText).toHaveBeenCalled();
			expect(ui.root.textContent).toContain("Diagnostics report copied");
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("diagnostics copy warns when clipboard access is unavailable", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("settings-help", { libraryKind: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		vi.stubGlobal("navigator", {});
		try {
			buttonByLabel(ui.root, "Copy diagnostics report")!.dispatch("click");
			await flush();
			expect(ui.root.textContent).toContain(
				"Clipboard access is unavailable; the diagnostics report was not copied",
			);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("diagnostics copy warns when the clipboard write promise rejects", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("settings-help", { libraryKind: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		vi.stubGlobal("navigator", {
			clipboard: {
				writeText: async () => {
					throw new Error("denied");
				},
			},
		});
		try {
			buttonByLabel(ui.root, "Copy diagnostics report")!.dispatch("click");
			await flush();
			expect(ui.root.textContent).toContain(
				"Clipboard copy failed; the diagnostics report was not copied",
			);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("diagnostics report content stays sanitized counts-only", async () => {
		const ui = createUiRuntime();
		ui.nav.navigate("settings-help", { libraryKind: null });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		let captured = "";
		const writeText = vi.fn(async (text: string) => {
			captured = text;
		});
		vi.stubGlobal("navigator", { clipboard: { writeText } });
		try {
			buttonByLabel(ui.root, "Copy diagnostics report")!.dispatch("click");
			await flush();
		} finally {
			vi.unstubAllGlobals();
		}
		const lines = captured.split("\n");
		expect(lines[0]).toBe("2ESDS diagnostics report");
		for (const line of lines.slice(1)) {
			expect(line).toMatch(/^[A-Za-z]+.*: [A-Za-z0-9:.\-/ ]*$/);
		}
		expect(captured).not.toMatch(/\/(Users|home)\//);
	});

	it("chrome Home navigation survives the renderer extraction", async () => {
		const ui = createUiRuntime();
		expect(ui.root.textContent).toContain("2ESDS \u00b7 library-home");
		buttonByLabel(ui.root, "Palette Library")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().destination).toBe("palette-library");
		expect(ui.root.textContent).toContain("Palette Library");

		buttonByLabel(ui.root, "Home")!.dispatch("click");
		await flush();
		expect(ui.nav.getState().destination).toBe("library-home");
		expect(ui.root.textContent).toContain("2ESDS \u00b7 library-home");
	});

	it("Back without a return destination renders the warning feedback", async () => {
		const ui = createUiRuntime();
		buttonByLabel(ui.root, "Back")!.dispatch("click");
		await flush();
		expect(ui.root.textContent).toContain("No return destination");
	});

	it("search focus revision focuses the search input in the renderer", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.nav.requestSearchFocus();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const searchInput = findById(ui.root, "esds-search-palette")!;
		expect(searchInput.focused).toBe(true);
		expect(ui.doc.activeElement).toBe(searchInput);
	});
});
