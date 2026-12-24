import { afterEach, describe, expect, it, vi } from "vitest";
import { ESDS_ROOT_CLASS } from "../../src/core/visualization/stylesheet";
import {
	ESDS_OWNED_ATTR,
	applyScopedStylesheet,
	clearScopedStyles,
	type DocumentLike,
	type StyleHostElement,
} from "../../src/platform/obsidian/styles/style-injector";
import {
	clearAllEsdsRoots,
	clearReadingViewSession,
	refreshReadingViewSession,
} from "../../src/platform/obsidian/reading-view/reading-view-adapter";

class StubHTMLElement {}

type MockEl = StyleHostElement & {
	instanceOf(type: unknown): boolean;
	_classes: Set<string>;
	_attrs: Map<string, string>;
	_styleVars: Set<string>;
};

function createDocumentLike(): DocumentLike & { created: MockEl[] } {
	const created: MockEl[] = [];
	return {
		created,
		createElement: (_tag: string) => {
			const el = createMockElement();
			created.push(el);
			return el;
		},
	};
}

function createMockElement(): MockEl {
	const classes = new Set<string>();
	const attrs = new Map<string, string>();
	const styleVars = new Set<string>();
	let child: MockEl | null = null;
	const el: MockEl = {
		instanceOf: (type: unknown) => type === StubHTMLElement,
		classList: {
			add: (token: string) => {
				classes.add(token);
			},
			remove: (token: string) => {
				classes.delete(token);
			},
		},
		setAttribute: (name: string, value: string) => {
			attrs.set(name, value);
		},
		removeAttribute: (name: string) => {
			attrs.delete(name);
		},
		getAttribute: (name: string) => attrs.get(name) ?? null,
		querySelector: (_selectors: string) => child,
		appendChild: (next: MockEl) => {
			child = next;
			return next;
		},
		textContent: "",
		style: {
			removeProperty: (name: string) => {
				styleVars.delete(name);
			},
			setProperty: (name: string) => {
				styleVars.add(name);
			},
		},
		_classes: classes,
		_attrs: attrs,
		_styleVars: styleVars,
	};
	return el;
}

function expectFullyCleared(root: MockEl): void {
	expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(false);
	expect(root._attrs.has(ESDS_OWNED_ATTR)).toBe(false);
	expect(root._attrs.has("data-esds-vars")).toBe(false);
	expect(root._styleVars.size).toBe(0);
}

function applySampleSession(root: MockEl, doc: DocumentLike, iteration: number): void {
	applyScopedStylesheet(root, doc, `.esds-root .st-le { color: #101010; } /* ${iteration} */`, [
		"--esds-role-le-color",
		"--esds-palette-id",
	]);
}

describe("Teardown idempotency (double-dispose safety)", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("clearScopedStyles is safe and idempotent when called twice", () => {
		const doc = createDocumentLike();
		const root = createMockElement();
		applySampleSession(root, doc, 1);
		expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(true);
		clearScopedStyles(root);
		expectFullyCleared(root);
		expect(() => clearScopedStyles(root)).not.toThrow();
		expectFullyCleared(root);
	});

	it("clearScopedStyles is safe on a root that was never owned", () => {
		const root = createMockElement();
		expect(() => clearScopedStyles(root)).not.toThrow();
		expectFullyCleared(root);
	});

	it("apply/clear/clear stays consistent across repeated property iterations", () => {
		const doc = createDocumentLike();
		for (let iteration = 0; iteration < 8; iteration += 1) {
			const root = createMockElement();
			applySampleSession(root, doc, iteration);
			expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(true);
			expect(root._attrs.get(ESDS_OWNED_ATTR)).toBe("1");
			clearScopedStyles(root);
			clearScopedStyles(root);
			expectFullyCleared(root);
			doc.created.length = 0;
		}
	});

	it("re-owning a cleared root works and a later double clear restores the clean state", () => {
		const doc = createDocumentLike();
		const root = createMockElement();
		applySampleSession(root, doc, 1);
		clearScopedStyles(root);
		clearScopedStyles(root);
		applySampleSession(root, doc, 2);
		expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(true);
		expect(root._attrs.get(ESDS_OWNED_ATTR)).toBe("1");
		clearScopedStyles(root);
		clearScopedStyles(root);
		expectFullyCleared(root);
	});

	it("clearReadingViewSession tolerates repeated calls on the same view root", () => {
		const doc = createDocumentLike();
		const root = createMockElement();
		applySampleSession(root, doc, 1);
		expect(() => {
			clearReadingViewSession(root);
			clearReadingViewSession(root);
		}).not.toThrow();
		expectFullyCleared(root);
	});

	it("refreshReadingViewSession reapplies the active session to existing Reading View sections", () => {
		vi.stubGlobal("HTMLElement", StubHTMLElement);
		const doc = createDocumentLike();
		const root = createMockElement();
		const container = {
			querySelectorAll: (selector: string) =>
				selector.includes("markdown-preview-section") ? [root] : [],
		} as unknown as ParentNode;
		const session = {
			stylesheet: ".esds-root{background-image:linear-gradient(#123,#123)}",
			ownedVariables: ["--esds-bg-images"],
		} as import("../../src/core/visualization/apply").StyleSession;

		refreshReadingViewSession(container, session, doc);
		expect(root._classes.has(ESDS_ROOT_CLASS)).toBe(true);
		expect(doc.created).toHaveLength(1);
		expect(doc.created[0]?.textContent).toBe(session.stylesheet);

		refreshReadingViewSession(container, null, doc);
		expectFullyCleared(root);
	});

	it("clearAllEsdsRoots double invocation over one container clears every owned root exactly", () => {
		vi.stubGlobal("HTMLElement", StubHTMLElement);
		const doc = createDocumentLike();
		const owned = createMockElement();
		const unowned = createMockElement();
		const root = createMockElement();
		applySampleSession(owned, doc, 1);
		applySampleSession(root, doc, 2);
		const container = {
			querySelectorAll: (_selectors: string) => [owned, unowned, root],
		} as unknown as ParentNode;
		expect(() => clearAllEsdsRoots(container)).not.toThrow();
		expectFullyCleared(owned);
		expectFullyCleared(root);
		expect(() => clearAllEsdsRoots(container)).not.toThrow();
		expectFullyCleared(owned);
		expectFullyCleared(unowned);
		expectFullyCleared(root);
	});

	it("plugin-style teardown survives a second full unload pass over mixed documents", () => {
		vi.stubGlobal("HTMLElement", StubHTMLElement);
		const doc = createDocumentLike();
		const firstWindowRoots = [createMockElement(), createMockElement()].map((root) => {
			applySampleSession(root, doc, 1);
			return root;
		});
		const secondWindowRoots = [createMockElement()].map((root) => {
			applySampleSession(root, doc, 2);
			return root;
		});
		const documents = [
			{ querySelectorAll: () => firstWindowRoots } as unknown as ParentNode,
			{ querySelectorAll: () => secondWindowRoots } as unknown as ParentNode,
		];
		const unloadOnce = () => {
			for (const container of documents) clearAllEsdsRoots(container);
		};
		expect(unloadOnce).not.toThrow();
		expect(unloadOnce).not.toThrow();
		for (const root of [...firstWindowRoots, ...secondWindowRoots]) {
			expectFullyCleared(root);
		}
	});
});
