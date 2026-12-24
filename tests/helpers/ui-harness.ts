import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { EditorSession } from "../../src/features/editors/editor-session";
import { MainViewRenderer } from "../../src/features/navigation/main-view-renderer";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import type { DebounceScheduler } from "../../src/features/navigation/search-debounce";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import type { OperationJournal } from "../../src/features/persistence/operation-journal";
import type { PackageFileIO } from "../../src/features/persistence/package-file-io";
import type { NoteStylingService } from "../../src/features/styling/note-styling-service";
import { SelectionModel } from "../../src/features/selection/selection-model";
import { createDemoCatalogSeed } from "../../src/features/catalogs/memory-catalog-repository";
import type { CatalogItem } from "../../src/features/catalogs/types";

type ListenerMap = Map<object, Map<string, Set<EventListener>>>;

export class FakeEl {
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
	private classTokens = new Set<string>();
	readonly classList = {
		add: (...tokens: string[]) => {
			for (const token of tokens) this.classTokens.add(token);
			this.className = [...this.classTokens].join(" ");
		},
		remove: (...tokens: string[]) => {
			for (const token of tokens) this.classTokens.delete(token);
			this.className = [...this.classTokens].join(" ");
		},
		contains: (token: string) => this.classTokens.has(token),
		toggle: (token: string, force?: boolean) => {
			const should = force ?? !this.classTokens.has(token);
			if (should) this.classTokens.add(token);
			else this.classTokens.delete(token);
			this.className = [...this.classTokens].join(" ");
			return should;
		},
	};
	readonly style: {
		setProperty: (name: string, value: string) => void;
		getPropertyValue: (name: string) => string;
		removeProperty: (name: string) => void;
		cssText: string;
	} = (() => {
		const props = new Map<string, string>();
		return {
			cssText: "",
			setProperty: (name: string, value: string) => {
				props.set(name, value);
			},
			getPropertyValue: (name: string) => props.get(name) ?? "",
			removeProperty: (name: string) => {
				props.delete(name);
			},
		};
	})();
	dataset: Record<string, string> = {};
	children: FakeEl[] = [];
	parent: FakeEl | null = null;
	attrs = new Map<string, string>();
	focused = false;
	private readonly listenerStore: ListenerMap;
	private readonly setActive: (el: FakeEl | null) => void;

	constructor(tag: string, listenerStore: ListenerMap, setActive: (el: FakeEl | null) => void) {
		this.tagName = tag.toUpperCase();
		this.listenerStore = listenerStore;
		this.setActive = setActive;
	}
	get textContent(): string {
		return this.ownText + this.children.map((c) => c.textContent).join("");
	}
	set textContent(value: string) {
		this.ownText = value;
		this.children = [];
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
	get childElementCount(): number {
		return this.children.length;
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
		for (const l of [...set]) {
			l({
				type,
				target: this,
				preventDefault: () => {},
				stopPropagation: () => {},
				stopImmediatePropagation: () => {},
			} as unknown as Event);
		}
	}
	focus() {
		this.focused = true;
		this.setActive(this);
	}
	querySelector(selector: string): FakeEl | null {
		if (selector.startsWith("#")) {
			return findById(this, selector.slice(1));
		}
		const attributeMatch = /^\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]+)["']?)?\]$/.exec(selector);
		if (attributeMatch) {
			const [, name, expected] = attributeMatch;
			return (
				findAll(this, (element) => {
					const actual = element.getAttribute(name!);
					return actual !== null && (expected === undefined || actual === expected);
				})[0] ?? null
			);
		}
		return null;
	}
}

export function findById(root: FakeEl, id: string): FakeEl | null {
	if (root.id === id) return root;
	for (const child of root.children) {
		const hit = findById(child, id);
		if (hit) return hit;
	}
	return null;
}

export function findAll(root: FakeEl, predicate: (el: FakeEl) => boolean): FakeEl[] {
	const out: FakeEl[] = [];
	const walk = (el: FakeEl) => {
		if (predicate(el)) out.push(el);
		for (const child of el.children) walk(child);
	};
	walk(root);
	return out;
}

export function findByAttr(root: FakeEl, name: string, value: string): FakeEl | null {
	return findAll(root, (el) => el.getAttribute(name) === value)[0] ?? null;
}

export function buttonByLabel(root: FakeEl, label: string): FakeEl | null {
	return findAll(root, (el) => el.tagName === "BUTTON" && el.textContent === label)[0] ?? null;
}

export function itemCards(root: FakeEl): FakeEl[] {
	return findAll(
		root,
		(el) => el.tagName === "ARTICLE" && Boolean(el.getAttribute("data-esds-item-id")),
	);
}

export function activityEventCards(root: FakeEl): FakeEl[] {
	return findAll(root, (el) => Boolean(el.getAttribute("data-esds-activity-event")));
}

export function flush(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

export interface UiRuntime {
	renderer: MainViewRenderer;
	root: FakeEl;
	nav: NavigationController;
	dispatcher: ActionDispatcher;
	editors: EditorSession;
	catalogs: MemoryCatalogRepository;
	library: MemoryLibraryRepository;
	session: LibrarySession;
	activityLog: ActivityLog;
	selection: SelectionModel;
	stored: { data: unknown };
	owner: { register(fn: () => void): void; dispose(): void };
	doc: { activeElement: FakeEl | null; createElement(tag: string): FakeEl };
}

export interface UiRuntimeOptions {
	seed?: CatalogItem[];
	library?: MemoryLibraryRepository;
	host?: PluginDataHost;
	journal?: OperationJournal;
	fileIO?: PackageFileIO;
	styling?: NoteStylingService;
	searchDebounceScheduler?: DebounceScheduler;
	/** Override the simulated feature-stage ceiling for UI action tests. */
	stageCeiling?: 6 | 7;
}

export function createUiRuntime(options: UiRuntimeOptions = {}): UiRuntime {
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
	const library = options.library ?? new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository(options.seed ?? createDemoCatalogSeed());
	const nav = new NavigationController();
	const activityLog = new ActivityLog();
	const stored: { data: unknown } = { data: null };
	const host: PluginDataHost = options.host ?? {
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
		options.journal,
		options.fileIO,
		options.styling,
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
			stageCeiling: options.stageCeiling ?? 7,
			...(input ? { input } : {}),
		}),
		library,
		...(options.searchDebounceScheduler
			? { searchDebounceScheduler: options.searchDebounceScheduler }
			: {}),
	});
	const root = new FakeEl("div", listeners, setActive);
	renderer.render(root as unknown as HTMLElement);
	return {
		renderer,
		root,
		nav,
		dispatcher,
		editors,
		catalogs,
		library,
		session,
		activityLog,
		selection,
		stored,
		owner,
		doc,
	};
}
