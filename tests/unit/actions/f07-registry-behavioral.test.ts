import { describe, expect, it } from "vitest";
import {
	ACTION_ID_SET,
	CANONICAL_ACTION_IDS,
} from "../../../src/features/actions/canonical-registry";
import { availabilityFor } from "../../../src/features/actions/registry";
import type { ActionContext } from "../../../src/features/actions/types";
import { semanticClassIds, type SemanticClassId } from "../../../src/core/semantic-classes/ids";
import type { PaletteColorRole, PaletteV2 } from "../../../src/core/palette/types";
import { MemoryCatalogRepository } from "../../../src/features/catalogs/memory-catalog-repository";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { LibrarySession } from "../../../src/features/persistence/library-session";
import { loadLibraryFromPluginData } from "../../../src/features/persistence/plugin-data-adapter";
import { createUiRuntime } from "../../helpers/ui-harness";

const CTX: ActionContext = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7,
};

describe("Cycle04 F07: registry behavioral evidence", () => {
	it("every canonical action id has a live handler in the wired runtime", () => {
		const ui = createUiRuntime();
		expect(CANONICAL_ACTION_IDS).toHaveLength(121);
		expect(ACTION_ID_SET.size).toBe(121);
		for (const id of CANONICAL_ACTION_IDS) {
			expect(ui.dispatcher.hasHandler(id), `missing handler: ${id}`).toBe(true);
		}
	});

	it("keeps Stage 6 object category moves enabled and durably persisted", async () => {
		const ui = createUiRuntime();
		const source = ui.library.createCategory({ name: "Source", ownerKind: "palette" });
		const target = ui.library.createCategory({ name: "Target", ownerKind: "palette" });
		if (!source.ok || !source.value || !target.ok || !target.value) {
			throw new Error("category fixtures failed");
		}
		const created = ui.library.createPalette({
			name: "Stage 6 move",
			categoryId: source.value.id,
		});
		if (!created.ok || !created.value) throw new Error("palette fixture failed");
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
			categoryId: target.value.id,
		});
		const stage6Context: ActionContext = { ...CTX, stageCeiling: 6, hasDurableStorage: true };
		const handlerRegistered = ui.dispatcher.hasHandler("action.object.move-category");
		expect(
			availabilityFor("action.object.move-category", stage6Context, handlerRegistered),
		).toBe("enabled");

		const result = await ui.dispatcher.dispatch("action.object.move-category", stage6Context);
		expect(result.tone).toBe("success");
		expect(ui.library.get("palette", created.value.id)?.categoryId).toBe(target.value.id);
		expect(ui.stored.data).not.toBeNull();
		const durableLibrary = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(
			{
				loadData: async () => ui.stored.data,
				saveData: async () => {},
			},
			durableLibrary,
		);
		expect(loaded.ok).toBe(true);
		expect(durableLibrary.get("palette", created.value.id)?.categoryId).toBe(target.value.id);
	});

	it("keeps Stage 6 object metadata updates enabled and durably persisted", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Stage 6 metadata" });
		if (!created.ok || !created.value) throw new Error("palette fixture failed");
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
		});
		const stage6Context: ActionContext = {
			...CTX,
			stageCeiling: 6,
			input: {
				kind: "palette",
				id: created.value.id,
				revision: created.value.revision,
				tags: "stage6, metadata",
			},
		};
		const handlerRegistered = ui.dispatcher.hasHandler("action.object.update-metadata");
		expect(
			availabilityFor("action.object.update-metadata", stage6Context, handlerRegistered),
		).toBe("enabled");

		const result = await ui.dispatcher.dispatch("action.object.update-metadata", stage6Context);
		expect(result.tone).toBe("success");
		const updated = ui.library.get("palette", created.value.id);
		expect(updated?.kind).toBe("palette");
		if (updated?.kind !== "palette") return;
		expect(updated.tags).toEqual(["stage6", "metadata"]);
		expect(ui.stored.data).not.toBeNull();
		const durableLibrary = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(
			{
				loadData: async () => ui.stored.data,
				saveData: async () => {},
			},
			durableLibrary,
		);
		expect(loaded.ok).toBe(true);
		const durable = durableLibrary.get("palette", created.value.id);
		expect(durable?.kind).toBe("palette");
		if (durable?.kind !== "palette") return;
		expect(durable.tags).toEqual(["stage6", "metadata"]);
	});

	it("allows Stage 6 object copy and rename actions when durable storage exists", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Stage 6 source" });
		if (!created.ok || !created.value) throw new Error("palette fixture failed");
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
		});
		const stage6Context: ActionContext = { ...CTX, stageCeiling: 6, hasDurableStorage: true };

		const createdFrom = await ui.dispatcher.dispatch(
			"action.object.create-from",
			stage6Context,
		);
		expect(createdFrom.tone).toBe("success");
		const focusedAfterCopy = ui.nav.getState().focusedItemId;
		expect(focusedAfterCopy).not.toBe(created.value.id);

		const duplicate = await ui.dispatcher.dispatch("action.object.duplicate", stage6Context);
		expect(duplicate.tone).toBe("success");

		const renamed = await ui.dispatcher.dispatch("action.object.rename", {
			...stage6Context,
			input: { name: "Stage 6 renamed copy" },
		});
		expect(renamed.tone).toBe("success");
		expect(ui.library.get("palette", focusedAfterCopy!)?.name).toBe("Stage 6 renamed copy");
		expect(ui.stored.data).not.toBeNull();
	});

	it("the deprecated alias routes to the trash.open handler behaviorally", async () => {
		const ui = createUiRuntime();
		const direct = await ui.dispatcher.dispatch("action.trash.open", CTX);
		expect(direct.tone).not.toBe("danger");
		const viaAlias = await ui.dispatcher.dispatch("action.library.open.trash", CTX);
		expect(viaAlias.tone).not.toBe("danger");
		expect(viaAlias).toEqual(direct);
	});

	it("updates object description and tags through the typed metadata contract and persists them", async () => {
		const ui = createUiRuntime();
		const semanticRoles = {} as Record<SemanticClassId, PaletteColorRole>;
		for (const id of semanticClassIds) semanticRoles[id] = { color: "#ffffff" };
		const payload: PaletteV2 = {
			schemaVersion: "2.0",
			type: "esds-palette",
			id: "metadata-palette",
			name: "Metadata palette",
			paletteVersion: "1.0",
			semanticRoles,
		};
		const created = ui.library.createPalette({ name: "Metadata palette", payload });
		expect(created.ok).toBe(true);
		if (!created.ok || !created.value) return;
		const createdRecord = created.value;
		expect((await ui.session.afterMutation()).ok).toBe(true);
		const current = ui.library.get("palette", createdRecord.id);
		if (!current || current.kind !== "palette") return;
		const result = await ui.dispatcher.dispatch("action.object.update-metadata", {
			...CTX,
			input: {
				kind: "palette",
				id: current.id,
				revision: current.revision,
				description: "Описание для карточки",
				tags: "english, grammar, english",
			},
		});
		expect(result.tone).toBe("success");
		const updated = ui.library.get("palette", current.id);
		expect(updated?.kind).toBe("palette");
		if (updated?.kind !== "palette") return;
		expect(updated.payload?.description).toBe("Описание для карточки");
		expect(updated.tags).toEqual(["english", "grammar"]);
		const durableLibrary = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(
			{
				loadData: async () => ui.stored.data,
				saveData: async () => {},
			},
			durableLibrary,
		);
		expect(loaded.ok).toBe(true);
		if (loaded.ok) {
			const durable = durableLibrary.get("palette", current.id);
			expect(durable?.kind).toBe("palette");
			if (durable?.kind !== "palette") return;
			expect(durable.payload?.description).toBe("Описание для карточки");
			expect(durable.tags).toEqual(["english", "grammar"]);
		}
	});

	it("refreshes from authoritative plugin storage and replaces stale catalog data", async () => {
		const ui = createUiRuntime();
		const host = {
			loadData: async () => ui.stored.data,
			saveData: async (data: unknown) => {
				ui.stored.data = data;
			},
		};
		const externalLibrary = new MemoryLibraryRepository();
		externalLibrary.createPalette({ name: "External authoritative item" });
		const externalSession = new LibrarySession(
			externalLibrary,
			new MemoryCatalogRepository([]),
			host,
		);
		expect((await externalSession.afterMutation()).ok).toBe(true);
		const result = await ui.dispatcher.dispatch("action.library.refresh", CTX);
		expect(result.tone).toBe("success");
		expect(ui.library.list("palette").map((record) => record.name)).toEqual([
			"External authoritative item",
		]);
		expect(
			ui.catalogs.query({
				libraryKind: "palette",
				queryText: "",
				categoryId: null,
				sortKey: "name",
				pageIndex: 0,
				pageSize: 10,
			}).totalCount,
		).toBe(1);
	});

	it("unknown ids still fail honestly with a danger feedback", async () => {
		const ui = createUiRuntime();
		const result = await ui.dispatcher.dispatch("action.definitely.not.registered", CTX);
		expect(result.tone).toBe("danger");
		expect(result.message).toContain("Unknown action");
	});
});
