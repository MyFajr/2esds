import { describe, expect, it } from "vitest";
import {
	resolveCoverItemId,
	renderCategoryCover,
} from "../../../src/features/navigation/category-cover";
import type { CatalogItem } from "../../../src/features/catalogs/types";
import type { PaletteRecord } from "../../../src/features/persistence/types";

const items: CatalogItem[] = [
	{
		ref: { libraryKind: "palette", id: "a" },
		name: "A",
		categoryId: "c",
		updatedAt: 1,
		favorite: false,
		lastOpenedAt: null,
		createdAt: 1,
		lastUsedAt: null,
	},
	{
		ref: { libraryKind: "palette", id: "b" },
		name: "B",
		categoryId: "c",
		updatedAt: 2,
		favorite: false,
		lastOpenedAt: null,
		createdAt: 1,
		lastUsedAt: null,
	},
];

describe("category cover", () => {
	it("prefers explicit coverItemId when listed in candidates", () => {
		expect(resolveCoverItemId("b", items)).toBe("b");
		expect(resolveCoverItemId(null, items)).toBe("a");
	});

	it("rejects trashed explicit cover and falls back", () => {
		const library = {
			get: () => ({ kind: "palette", categoryId: "c", trashedAt: 99 }),
		};
		expect(resolveCoverItemId("b", items, { kind: "palette", categoryId: "c", library })).toBe(
			"a",
		);
	});

	it("rejects cross-kind cover reference", () => {
		const library = {
			get: () => ({ kind: "background", categoryId: "c", trashedAt: null }),
		};
		expect(resolveCoverItemId("b", items, { kind: "palette", categoryId: "c", library })).toBe(
			"a",
		);
	});

	it("renders palette cover canvas from roleColors", () => {
		const doc = {
			createElement(tag: string) {
				const children: unknown[] = [];
				return {
					tagName: tag.toUpperCase(),
					className: "",
					style: { setProperty() {} },
					children,
					setAttribute() {},
					appendChild(c: unknown) {
						children.push(c);
					},
				};
			},
		} as unknown as Document;
		const host = {
			classList: { remove() {}, add() {} },
			textContent: "",
			appendChild() {},
			setAttribute() {},
		} as unknown as HTMLElement;
		const palette: PaletteRecord = {
			id: "p1",
			kind: "palette",
			name: "P",
			categoryId: null,
			schemaVersion: 1,
			revision: 1,
			createdAt: 1,
			updatedAt: 1,
			favorite: false,
			trashedAt: null,
			notes: "",
			roleColors: { le: "#0ff", fo: "#f0f", te: "#ff0" },
			tags: [],
		};
		expect(renderCategoryCover(doc, host, "palette", "p1", { get: () => palette }, "P")).toBe(
			"palette",
		);
	});

	it("empty category yields empty cover", () => {
		const doc = {
			createElement() {
				return {};
			},
		} as unknown as Document;
		const host = {
			classList: { remove() {}, add() {} },
			textContent: "",
			appendChild() {},
			setAttribute() {},
		} as unknown as HTMLElement;
		expect(renderCategoryCover(doc, host, "palette", null, null, null)).toBe("empty");
	});
});
