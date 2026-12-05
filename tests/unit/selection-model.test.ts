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
		expect(model.getSnapshot()?.completeScope).toBe(true);
	});

	it("detects stale query without silently expanding selection", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "old", queryRevision: 1, categoryId: null }, [
			"a",
		]);
		expect(model.isStaleFor({ queryText: "new", queryRevision: 2, categoryId: null })).toBe(
			true,
		);
	});

	it("disables invert without complete scope and allows after select-all", () => {
		const model = new SelectionModel();
		model.toggle(
			{ libraryKind: "palette", id: "a" },
			{ queryText: "", queryRevision: 1, categoryId: null },
		);
		expect(model.canInvert()).toBe(false);
		expect(
			model.invert(["a", "b"], { queryText: "", queryRevision: 1, categoryId: null }),
		).toBe(false);
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
			"c",
		]);
		expect(model.canInvert()).toBe(true);
		expect(
			model.invert(["a", "b", "c"], { queryText: "", queryRevision: 1, categoryId: null }),
		).toBe(true);
		expect(model.count()).toBe(0);
	});

	it("refuses to invert a stale query snapshot", () => {
		const model = new SelectionModel();
		const original = { queryText: "old", queryRevision: 7, categoryId: "grammar" };
		model.selectAllQuery("palette", original, ["a", "b"]);
		expect(
			model.invert(["a", "b", "c"], {
				queryText: "new",
				queryRevision: 7,
				categoryId: "grammar",
			}),
		).toBe(false);
		expect(model.getSnapshot()?.explicitIds).toEqual(new Set(["a", "b"]));
		expect(model.invert(["a", "b", "c"], original)).toBe(true);
		expect(model.getSnapshot()?.explicitIds).toEqual(new Set(["c"]));
	});

	it("continues after an individual bulk operation throws", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
		]);
		const report = model.bulkFavoriteSession("action.selection.favorite.add", (id) => {
			if (id === "a") throw new Error("fixture failure");
			return "succeeded";
		});
		expect(report.attempted).toBe(2);
		expect(report.failed).toBe(1);
		expect(report.succeeded).toBe(1);
		expect(report.items[0]?.reason).toBe("Session operation failed.");
	});

	it("rejects cross-kind category moves", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
		]);
		expect(model.assertMoveKind("background").ok).toBe(false);
		expect(model.assertMoveKind("palette").ok).toBe(true);
	});

	it("builds bulk OperationReport without Stage 7 writes", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
		]);
		const report = model.bulkFavoriteSession("action.selection.favorite.add", (id) =>
			id === "a" ? "succeeded" : "unchanged",
		);
		expect(report.attempted).toBe(2);
		expect(report.succeeded).toBe(1);
		expect(report.unchanged).toBe(1);
		expect(report.outcomeUnknown).toBe(false);
	});
});
