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
			model.invert(["a", "b", "c"], {
				queryText: "",
				queryRevision: 1,
				categoryId: null,
			}),
		).toBe(true);
		expect(model.count()).toBe(0);
	});

	it("rejects invert after the query snapshot becomes stale", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "old", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
		]);
		expect(
			model.invert(["a", "b", "c"], {
				queryText: "new",
				queryRevision: 2,
				categoryId: null,
			}),
		).toBe(false);
		expect(model.count()).toBe(2);
	});

	it("counts thrown bulk operations as failed rather than reporting success", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
		]);
		const report = model.bulkFavoriteSession("action.selection.favorite.add", () => {
			throw new Error("simulated failure");
		});
		expect(report.attempted).toBe(1);
		expect(report.failed).toBe(1);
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

	it("reports bulk trash outcomes without outcomeUnknown", () => {
		const model = new SelectionModel();
		model.selectAllQuery("palette", { queryText: "", queryRevision: 1, categoryId: null }, [
			"a",
			"b",
		]);
		const report = model.bulkTrashSession("action.selection.trash", (id) =>
			id === "a" ? "succeeded" : "failed",
		);
		expect(report.succeeded).toBe(1);
		expect(report.failed).toBe(1);
		expect(report.outcomeUnknown).toBe(false);
	});
});
