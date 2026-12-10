import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import { MemoryCatalogRepository } from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import type { PluginDataHost } from "../../src/features/persistence/plugin-data-adapter";
import { SelectionModel } from "../../src/features/selection/selection-model";

const STAGE7_CONTEXT = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function createRuntime() {
	const dispatcher = new ActionDispatcher();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository([]);
	const nav = new NavigationController();
	const activityLog = new ActivityLog();
	const stored: { data: unknown } = { data: null };
	const host: PluginDataHost = {
		loadData: async () => stored.data,
		saveData: async (data: unknown) => {
			stored.data = data;
		},
	};
	const session = new LibrarySession(library, catalogs, host);
	registerNavigationActions(
		dispatcher,
		nav,
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		activityLog,
	);
	return { dispatcher, library, nav, session, stored };
}

function updateName(
	library: MemoryLibraryRepository,
	id: string,
	expectedRevision: number,
	name: string,
) {
	const outcome = library.update("palette", id, expectedRevision, { name });
	if (!outcome.ok || !outcome.value) throw new Error(`update failed: ${outcome.code}`);
	return outcome.value;
}

describe("AUD-009 durable object versions", () => {
	it("update captures a pre-mutation version snapshot", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const versions = library.listObjectVersions("palette", created.value.id);
		expect(versions).toHaveLength(1);
		const newest = versions[0];
		expect(newest?.record.name).toBe("v1");
		expect(newest?.record.revision).toBe(1);
		expect(newest?.revision).toBe(1);
		expect(newest?.source).toBe("edit");
		expect(newest?.kind).toBe("palette");
		expect(newest?.recordId).toBe(created.value.id);
	});

	it("versions are ordered newest-first per object", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		updateName(library, created.value.id, 2, "v3");
		const versions = library.listObjectVersions("palette", created.value.id);
		expect(versions.map((version) => version.record.name)).toEqual(["v2", "v1"]);
		expect(versions.map((version) => version.record.revision)).toEqual([2, 1]);
	});

	it("restore applies old content as a new revision and keeps the history", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1", notes: "origin" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const versionId = library.listObjectVersions("palette", created.value.id)[0]?.id;
		if (!versionId) throw new Error("fixture failed");
		const outcome = library.restoreObjectVersion("palette", created.value.id, versionId, 2);
		expect(outcome.ok).toBe(true);
		if (!outcome.ok || !outcome.value) throw new Error("restore failed");
		expect(outcome.value.name).toBe("v1");
		expect(outcome.value.kind === "palette" ? outcome.value.notes : null).toBe("origin");
		expect(outcome.value.revision).toBe(3);
		expect(outcome.value.contentHash).not.toBeNull();
		const versions = library.listObjectVersions("palette", created.value.id);
		expect(versions).toHaveLength(2);
		expect(versions[0]?.source).toBe("restore");
		expect(versions[0]?.record.name).toBe("v2");
		expect(versions[0]?.revision).toBe(2);
		expect(versions[1]?.record.name).toBe("v1");
		const activity = library
			.listActivity()
			.find((event) => event.operation === "version-restore");
		expect(activity?.reversible).toBe(true);
	});

	it("restore refuses a stale revision and an unknown version id", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const versionId = library.listObjectVersions("palette", created.value.id)[0]?.id;
		if (!versionId) throw new Error("fixture failed");
		const stale = library.restoreObjectVersion("palette", created.value.id, versionId, 1);
		expect(stale.ok).toBe(false);
		if (stale.ok) throw new Error("restore should have failed");
		expect(stale.code).toBe("REVISION_CONFLICT");
		const unknown = library.restoreObjectVersion("palette", created.value.id, "ver-nope", 2);
		expect(unknown.ok).toBe(false);
		if (unknown.ok) throw new Error("restore should have failed");
		expect(unknown.code).toBe("VERSION_NOT_FOUND");
		expect(library.get("palette", created.value.id)?.name).toBe("v2");
	});

	it("a dangling categoryId is nulled instead of restored", () => {
		const library = new MemoryLibraryRepository();
		const category = library.createCategory({ name: "Cat", ownerKind: "palette" });
		if (!category.ok || !category.value) throw new Error("fixture failed");
		const created = library.createPalette({
			name: "v1",
			categoryId: category.value.id,
		});
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const removed = library.deleteCategory(category.value.id, "uncategorized", 1);
		expect(removed.ok).toBe(true);
		expect(library.get("palette", created.value.id)?.categoryId).toBeNull();
		const currentRevision = library.get("palette", created.value.id)?.revision;
		if (typeof currentRevision !== "number") throw new Error("fixture failed");
		const versionId = library.listObjectVersions("palette", created.value.id)[0]?.id;
		if (!versionId) throw new Error("fixture failed");
		const outcome = library.restoreObjectVersion(
			"palette",
			created.value.id,
			versionId,
			currentRevision,
		);
		expect(outcome.ok).toBe(true);
		if (!outcome.ok || !outcome.value) throw new Error("restore failed");
		expect(outcome.value.name).toBe("v1");
		expect(outcome.value.categoryId).toBeNull();
	});

	it("palette and background version histories are isolated", () => {
		const library = new MemoryLibraryRepository();
		const palette = library.createPalette({ name: "p1" });
		const background = library.createBackground({ name: "b1" });
		if (!palette.ok || !palette.value || !background.ok || !background.value) {
			throw new Error("fixture failed");
		}
		updateName(library, palette.value.id, 1, "p2");
		expect(library.listObjectVersions("background", background.value.id)).toHaveLength(0);
		const bgUpdate = library.update("background", background.value.id, 1, {
			name: "b2",
		});
		expect(bgUpdate.ok).toBe(true);
		const paletteVersions = library.listObjectVersions("palette", palette.value.id);
		const backgroundVersions = library.listObjectVersions("background", background.value.id);
		expect(paletteVersions).toHaveLength(1);
		expect(backgroundVersions).toHaveLength(1);
		expect(paletteVersions[0]?.record.name).toBe("p1");
		expect(backgroundVersions[0]?.record.name).toBe("b1");
	});

	it("per-record retention keeps at most 20 versions and drops the oldest", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v0" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		let revision = 1;
		for (let index = 1; index <= 25; index += 1) {
			updateName(library, created.value.id, revision, `v${index}`);
			revision += 1;
		}
		const versions = library.listObjectVersions("palette", created.value.id);
		expect(versions).toHaveLength(20);
		expect(versions[0]?.record.revision).toBe(25);
		expect(versions[19]?.record.revision).toBe(6);
	});

	it("version history survives reload through snapshot round trip", () => {
		const library = new MemoryLibraryRepository();
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const raw = JSON.parse(JSON.stringify(library.exportSnapshot())) as Parameters<
			MemoryLibraryRepository["importSnapshot"]
		>[0];
		const reloaded = new MemoryLibraryRepository();
		const imported = reloaded.importSnapshot(raw, "replace");
		expect(imported.ok).toBe(true);
		const versions = reloaded.listObjectVersions("palette", created.value.id);
		expect(versions).toHaveLength(1);
		expect(versions[0]?.record.name).toBe("v1");
		const restored = reloaded.restoreObjectVersion(
			"palette",
			created.value.id,
			versions[0]?.id ?? "",
			2,
		);
		expect(restored.ok).toBe(true);
		if (!restored.ok || !restored.value) throw new Error("restore failed");
		expect(restored.value.name).toBe("v1");
	});

	it("action.object.versions.open reports history and warns without an object", async () => {
		const { dispatcher, library, nav } = createRuntime();
		const empty = await dispatcher.dispatch("action.object.versions.open", STAGE7_CONTEXT);
		expect(empty.tone).toBe("warning");
		const created = library.createPalette({ name: "v1" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		nav.navigate("palette-library", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
		});
		const noHistory = await dispatcher.dispatch("action.object.versions.open", STAGE7_CONTEXT);
		expect(noHistory.tone).toBe("success");
		updateName(library, created.value.id, 2, "v3");
		const result = await dispatcher.dispatch("action.object.versions.open", STAGE7_CONTEXT);
		expect(result.tone).toBe("success");
		expect(result.message).toContain("2 version(s)");
		expect(result.message).toContain("palette");
	});

	it("action.object.version.restore restores through the dispatcher with durable readback", async () => {
		const { dispatcher, library, nav, stored } = createRuntime();
		const created = library.createPalette({ name: "v1", notes: "origin" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		updateName(library, created.value.id, 1, "v2");
		const versionId = library.listObjectVersions("palette", created.value.id)[0]?.id;
		if (!versionId) throw new Error("fixture failed");
		nav.navigate("palette-library", {
			libraryKind: "palette",
			focusedItemId: created.value.id,
		});
		const missingInput = await dispatcher.dispatch("action.object.version.restore", {
			...STAGE7_CONTEXT,
		});
		expect(missingInput.tone).toBe("warning");
		const unconfirmed = await dispatcher.dispatch("action.object.version.restore", {
			...STAGE7_CONTEXT,
			input: { versionId, expectedRevision: 2 },
		});
		expect(unconfirmed.tone).toBe("warning");
		expect(unconfirmed.message).toContain("confirmation");
		expect(library.get("palette", created.value.id)?.name).toBe("v2");
		const result = await dispatcher.dispatch("action.object.version.restore", {
			...STAGE7_CONTEXT,
			input: { versionId, expectedRevision: 2, confirmed: true },
		});
		expect(result.tone).toBe("success");
		expect(result.message).toContain("Version restored");
		expect(result.message).toContain("revision 3");
		const current = library.get("palette", created.value.id);
		expect(current?.name).toBe("v1");
		expect(current && current.kind === "palette" ? current.notes : null).toBe("origin");
		const envelope = stored.data as { library?: { objectVersions?: unknown[] } } | null;
		expect(envelope?.library?.objectVersions).toHaveLength(2);
	});
});
