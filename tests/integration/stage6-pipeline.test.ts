import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import {
	CANONICAL_ACTION_IDS,
	FEEDBACK_PROFILES,
} from "../../src/features/actions/canonical-registry";
import { isVisualMetadataComplete } from "../../src/features/actions/action-visual-metadata";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { SelectionModel } from "../../src/features/selection/selection-model";
import { semanticClassIds } from "../../src/core/semantic-classes/ids";

function harness() {
	const navigation = new NavigationController();
	const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
	const selection = new SelectionModel();
	const editors = new EditorSession();
	const actions = new ActionDispatcher();
	registerNavigationActions(actions, navigation, catalogs, selection, editors);
	const ctx = {
		hasPaletteSelection: false,
		hasBackgroundSelection: false,
		canApplyPreview: false,
		stageCeiling: 6 as const,
	};
	return { navigation, catalogs, selection, editors, actions, ctx };
}

describe("Stage 6.7 integration pipeline (host-independent)", () => {
	it("navigates palette library, searches, pages, and keeps Background separate", async () => {
		const { navigation, catalogs, actions, ctx } = harness();
		await actions.dispatch("action.library.open.palette", ctx);
		expect(navigation.getState().destination).toBe("palette-library");
		expect(navigation.getState().libraryKind).toBe("palette");
		navigation.setQuery("Palette 1");
		const page = catalogs.query({
			libraryKind: "palette",
			queryText: navigation.getState().queryText,
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 12,
		});
		expect(page.items.every((item) => item.ref.libraryKind === "palette")).toBe(true);
		expect(page.items.some((item) => item.name.includes("Palette 1"))).toBe(true);
		const bg = catalogs.query({
			libraryKind: "background",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 12,
		});
		expect(bg.items.every((item) => item.ref.libraryKind === "background")).toBe(true);
	});

	it("select-all snapshot survives paging and invert requires complete scope", async () => {
		const { catalogs, selection, actions, ctx } = harness();
		await actions.dispatch("action.library.open.palette", ctx);
		await actions.dispatch("action.selection.select-all-results", ctx);
		expect(selection.count()).toBeGreaterThan(12);
		expect(selection.getSnapshot()?.completeScope).toBe(true);
		const page1 = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 1,
			pageSize: 12,
		});
		// Selection count is not limited to DOM page size.
		expect(selection.count()).toBeGreaterThan(page1.items.length);
		await actions.dispatch("action.selection.invert", ctx);
		expect(selection.canInvert() || selection.count() === 0).toBe(true);
	});

	it("opens palette editor, validates roles, and keeps preview non-mutating on catalog", async () => {
		const { catalogs, editors, actions, ctx } = harness();
		const before = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		}).totalCount;
		await actions.dispatch("action.library.open.palette", ctx);
		await actions.dispatch("action.object.create", ctx);
		const draft = editors.getDraft();
		expect(draft?.kind).toBe("palette");
		editors.updateName("Integration Palette");
		editors.setRoleColor(semanticClassIds[0]!, "#abcdef");
		const preview = await actions.dispatch("action.palette.apply", {
			...ctx,
			canApplyPreview: true,
		});
		expect(preview.tone === "success" || preview.tone === "warning").toBe(true);
		const after = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		}).totalCount;
		expect(after).toBe(before);
	});

	it("hides Stage 7 actions at stageCeiling 6", async () => {
		const { actions, ctx } = harness();
		const result = await actions.dispatch("action.import.palette", ctx);
		expect(result.tone).toBe("warning");
		expect(result.message.toLowerCase()).toContain("stage 7");
	});

	it("rejects Background move for Palette selection", async () => {
		const { selection, actions, ctx } = harness();
		await actions.dispatch("action.library.open.palette", ctx);
		await actions.dispatch("action.selection.select-all-results", ctx);
		expect(selection.assertMoveKind("background").ok).toBe(false);
		const move = await actions.dispatch("action.selection.move-category", ctx);
		expect(move.tone === "success" || move.tone === "warning").toBe(true);
	});
});

describe("Stage 6.7 lifecycle (host-independent)", () => {
	it("unsubscribes navigation listeners without orphan callbacks", () => {
		const navigation = new NavigationController();
		let hits = 0;
		const stop = navigation.subscribe(() => {
			hits += 1;
		});
		navigation.navigate("palette-library");
		expect(hits).toBe(1);
		stop();
		navigation.navigate("background-library");
		expect(hits).toBe(1);
	});

	it("editor discard closes draft without persistence", () => {
		const editors = new EditorSession();
		editors.open("background", "bg-draft", "Tmp");
		expect(editors.getDraft()).not.toBeNull();
		editors.close();
		expect(editors.getDraft()).toBeNull();
	});
});

describe("Stage 6.7 cross-cutting invariants", () => {
	it("retains 30 semantic IDs, 121 actions, 13 profiles, and G-07 completeness", () => {
		expect(semanticClassIds.length).toBe(30);
		expect(CANONICAL_ACTION_IDS.length).toBe(121);
		expect(FEEDBACK_PROFILES.length).toBe(13);
		expect(isVisualMetadataComplete()).toBe(true);
	});
});

describe("Stage 6.7 selection bulk report and stale query", () => {
	it("emits OperationReport for session bulk favorite", async () => {
		const { selection, actions, ctx, catalogs } = harness();
		await actions.dispatch("action.library.open.palette", ctx);
		await actions.dispatch("action.selection.select-all-results", ctx);
		const report = selection.bulkFavoriteSession("action.selection.favorite.add", (id) => {
			const ok = catalogs.setFavorite("palette", id, true);
			return ok ? "succeeded" : "failed";
		});
		expect(report.attempted).toBe(selection.count());
		expect(report.succeeded + report.failed + report.unchanged).toBe(report.attempted);
		expect(report.outcomeUnknown).toBe(false);
	});

	it("marks selection stale after query change without retargeting ids", async () => {
		const { navigation, selection, actions, ctx } = harness();
		await actions.dispatch("action.library.open.palette", ctx);
		await actions.dispatch("action.selection.select-all-results", ctx);
		const before = selection.count();
		navigation.setQuery("changed-query");
		expect(
			selection.isStaleFor({
				queryText: navigation.getState().queryText,
				queryRevision: navigation.getState().queryRevision,
				categoryId: navigation.getState().categoryId,
			}),
		).toBe(true);
		expect(selection.count()).toBe(before);
	});
});
