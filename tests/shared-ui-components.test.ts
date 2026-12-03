import { describe, expect, it } from "vitest";
import {
	createButton,
	createDialogShell,
	createTextInput,
} from "../src/features/shared-ui/components";
import { registerUiListener } from "../src/features/shared-ui/contracts";
import { buildUiStylesheet } from "../src/features/shared-ui/stylesheet";

type ListenerMap = Map<object, Map<string, Set<EventListener>>>;

class FakeEl {
	tagName: string;
	id = "";
	className = "";
	textContent = "";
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
	showModal() {
		this.open = true;
	}
	close() {
		if (!this.open) return;
		this.open = false;
		this.dispatch("close");
	}
	querySelector(_sel: string): FakeEl | null {
		const walk = (el: FakeEl): FakeEl | null => {
			if (el.tagName === "BUTTON") return el;
			for (const c of el.children) {
				const hit = walk(c);
				if (hit) return hit;
			}
			return null;
		};
		return walk(this);
	}
}

function createHarness() {
	const listeners: ListenerMap = new Map();
	let activeElement: FakeEl | null = null;
	const setActive = (el: FakeEl | null) => {
		activeElement = el;
	};
	const documentRef = {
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
	return {
		document: documentRef as unknown as Document,
		owner,
		listeners,
		asEl: (node: object): FakeEl => node as FakeEl,
	};
}

describe("shared-ui components and lifecycle", () => {
	it("registerUiListener removes the handler on dispose and is idempotent", () => {
		const { document, owner, listeners, asEl } = createHarness();
		const el = document.createElement("button");
		let count = 0;
		registerUiListener(owner, el, "click", () => {
			count += 1;
		});
		expect(listeners.get(asEl(el))?.get("click")?.size).toBe(1);
		asEl(el).dispatch("click");
		expect(count).toBe(1);
		owner.dispose();
		expect(listeners.get(asEl(el))?.get("click")?.size ?? 0).toBe(0);
		asEl(el).dispatch("click");
		expect(count).toBe(1);
		owner.dispose();
	});

	it("text input links description and error via aria-describedby and marks invalid", () => {
		const { document, owner } = createHarness();
		const view = createTextInput(document, owner, {
			id: "title",
			label: "Title",
			description: "Help text",
			error: "Required",
		});
		expect(view.input.getAttribute("aria-invalid")).toBe("true");
		const described = view.input.getAttribute("aria-describedby") ?? "";
		expect(described.split(" ").sort().join(" ")).toBe("title-description title-error");
		expect(view.error?.getAttribute("role")).toBe("alert");
		expect(view.error?.textContent).toBe("Required");
	});

	it("dialog exposes accessible name, focuses inside on open, restores trigger on close", () => {
		const { document, owner, asEl } = createHarness();
		const trigger = document.createElement("button");
		asEl(trigger).focus();
		const dialog = createDialogShell(document, owner, {
			id: "confirm",
			title: "Confirm delete",
			description: "This cannot be undone",
		});
		expect(dialog.root.getAttribute("aria-labelledby")).toBe("confirm-title");
		expect(dialog.root.getAttribute("aria-describedby")).toBe("confirm-description");
		expect(dialog.root.getAttribute("aria-modal")).toBe("true");
		dialog.open(trigger);
		expect(dialog.root.open).toBe(true);
		expect(asEl(document.activeElement as object).tagName).toBe("BUTTON");
		dialog.close();
		expect(dialog.root.open).toBe(false);
		expect(document.activeElement).toBe(trigger);
	});

	it("dialog dispose closes, restores focus, and removes the node without stacking listeners", () => {
		const { document, owner, listeners, asEl } = createHarness();
		const trigger = document.createElement("button");
		const dialog = createDialogShell(document, owner, {
			id: "once",
			title: "Once",
		});
		dialog.open(trigger);
		expect(listeners.get(asEl(dialog.root))?.get("close")?.size).toBe(1);
		owner.dispose();
		expect(dialog.root.open).toBe(false);
		expect(dialog.root.isConnected).toBe(false);
		owner.dispose();
		expect(listeners.get(asEl(dialog.root))?.get("close")?.size ?? 0).toBe(0);
	});

	it("button callback fires only while owned lifecycle is active", () => {
		const { document, owner, asEl } = createHarness();
		let n = 0;
		const button = createButton(document, owner, {
			label: "Save",
			onActivate: () => {
				n += 1;
			},
		});
		expect(button.getAttribute("aria-label")).toBe("Save");
		asEl(button).dispatch("click");
		expect(n).toBe(1);
		owner.dispose();
		asEl(button).dispatch("click");
		expect(n).toBe(1);
	});

	it("UI stylesheet stays under the plugin-owned root and avoids global selectors", () => {
		const css = buildUiStylesheet();
		expect(css.includes(".esds-ui")).toBe(true);
		expect(css).not.toMatch(/(?:^|})body\s*\{/);
		expect(css).not.toMatch(/(?:^|})html\s*\{/);
		expect(css.includes("workspace")).toBe(false);
		expect(css.includes("@container esds-ui")).toBe(true);
		expect(css.includes("prefers-reduced-motion")).toBe(true);
	});
});
