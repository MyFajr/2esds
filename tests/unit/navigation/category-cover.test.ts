import { describe, expect, it } from "vitest";
import {
	resolveCoverItemId,
	renderCategoryCover,
} from "../../../src/features/navigation/category-cover";
import type { CatalogItem } from "../../../src/features/catalogs/types";
import type { PaletteRecord } from "../../../src/features/persistence/types";

describe("category cover", () => {
	it("prefers explicit coverItemId over first catalog item", () => {
		const items: CatalogItem[] = [
			{
				ref: { libraryKind: "palette", id: "a" },
				name: "A",
				categoryId: "c",
				updatedAt: 1,
				favorite: false,
				lastOpenedAt: null,
			},
			{
				ref: { libraryKind: "palette", id: "b" },
				name: "B",
				categoryId: "c",
				updatedAt: 2,
				favorite: false,
				lastOpenedAt: null,
			},
		];
		expect(resolveCoverItemId("b", items)).toBe("b");
		expect(resolveCoverItemId(null, items)).toBe("a");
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
			replaceChildren() {},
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
		const kind = renderCategoryCover(
			doc,
			host,
			"palette",
			"p1",
			{
				get: () => palette,
			},
			"P",
		);
		expect(kind).toBe("palette");
	});

	it("empty category yields empty cover", () => {
		const doc = {
			createElement() {
				return {};
			},
		} as unknown as Document;
		const host = {
			classList: { remove() {}, add() {} },
			replaceChildren() {},
			textContent: "",
			appendChild() {},
			setAttribute() {},
		} as unknown as HTMLElement;
		expect(renderCategoryCover(doc, host, "palette", null, null, null)).toBe("empty");
	});
});
