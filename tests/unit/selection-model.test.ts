import { describe, expect, it } from "vitest";
import { SelectionModel } from "../../src/features/selection/selection-model";

describe("SelectionModel", () => {
	it("does not mix palette and background refs", () => {
		const model = new SelectionModel();
		const q = { queryText: "", queryRevision: 1, categoryId: null };
		model.toggle({ libraryKind: "palette", id: "a" }, q);
		model.toggle({ libraryKind: "background", id: "b" }, q);
		expect(model.getSnapshot()?.libraryKind).toBe("background");
		expect(model.isSelected({ libraryKind: "palette", id: "a" })).toBe(false);
	});

	it("select-all uses full id set for the query snapshot", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "x", queryRevision: 3, categoryId: null }, [
			"1",
			"2",
			"3",
		]);
		expect(model.count()).toBe(3);
		expect(model.getSnapshot()?.mode).toBe("query-all");
	});

	it("can be rebuilt from inverted id lists", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
		]);
		expect(model.count()).toBe(2);
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"c",
		]);
		expect(model.count()).toBe(1);
		expect(model.isSelected({ libraryKind: "palette", id: "c" })).toBe(true);
	});
});
