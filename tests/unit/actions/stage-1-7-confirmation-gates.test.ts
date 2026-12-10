import { describe, expect, it } from "vitest";
import { CANONICAL_ACTION_IDS } from "../../../src/features/actions/canonical-registry";
import { getActionInteractionPolicy } from "../../../src/features/actions/registry";
import {
	buttonByLabel,
	createUiRuntime,
	findByAttr,
	findAll,
	flush,
} from "../../helpers/ui-harness";
import type { UiRuntime } from "../../helpers/ui-harness";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";

const stage7Context = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7 as const,
};

function createVersionedRuntime(): {
	ui: ReturnType<typeof createUiRuntime>;
	id: string;
	versionId: string;
} {
	const library = new MemoryLibraryRepository();
	const created = library.createPalette({ name: "v1", notes: "origin" });
	if (!created.ok || !created.value) throw new Error("fixture failed");
	library.update("palette", created.value.id, created.value.revision, { name: "v2" });
	const versionId = library.listObjectVersions("palette", created.value.id)[0]?.id;
	if (!versionId) throw new Error("fixture failed");
	const ui = createUiRuntime({
		library,
		seed: [
			{
				ref: { libraryKind: "palette", id: created.value.id },
				name: "v2",
				categoryId: "grammar",
				updatedAt: created.value.updatedAt,
				favorite: false,
				lastOpenedAt: null,
				createdAt: 1,
				lastUsedAt: null,
			},
		],
	});
	ui.nav.navigate("details-preview", {
		libraryKind: "palette",
		focusedItemId: created.value.id,
		retainReturn: true,
	});
	return { ui, id: created.value.id, versionId };
}

function focusAndTrash(ui: UiRuntime, itemId: string): void {
	ui.nav.navigate("details-preview", {
		libraryKind: "palette",
		focusedItemId: itemId,
		retainReturn: true,
	});
	const trashed = ui.library.trash(
		"palette",
		itemId,
		ui.library.get("palette", itemId)!.revision,
	);
	if (!trashed.ok) throw new Error("fixture failed");
}

describe("Stage 1-7 audit: confirmation gates in the actual handlers", () => {
	it("marks irreversible destructive/restore actions as handler-gated in the interaction policy", () => {
		const gated = CANONICAL_ACTION_IDS.filter(
			(id) => getActionInteractionPolicy(id)?.confirmation === "required-handler-gate",
		);
		expect(gated).toContain("action.trash.delete-permanently");
		expect(gated).toContain("action.object.version.restore");
		for (const id of [
			"action.object.trash",
			"action.selection.trash",
			"action.category.merge",
			"action.category.trash",
			"action.backup.restore.commit",
			"action.settings.reset",
			"action.trash.empty",
			"action.activity-log.clear",
		]) {
			expect(gated).toContain(id);
		}
	});

	it("trash.delete-permanently refuses to mutate without explicit confirmation", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Doomed" });
		if (!created.ok || !created.value) throw new Error("fixture failed");
		focusAndTrash(ui, created.value.id);

		const unconfirmed = await ui.dispatcher.dispatch(
			"action.trash.delete-permanently",
			stage7Context,
		);
		expect(unconfirmed.tone).toBe("warning");
		expect(unconfirmed.message).toContain("confirmation");
		expect(ui.library.get("palette", created.value.id)?.trashedAt ?? null).not.toBeNull();

		const confirmed = await ui.dispatcher.dispatch("action.trash.delete-permanently", {
			...stage7Context,
			input: { confirmed: true },
		});
		expect(confirmed.tone).toBe("success");
		expect(ui.library.get("palette", created.value.id)).toBeNull();
	});

	it("object.version.restore refuses to mutate without explicit confirmation", async () => {
		const { ui, id, versionId } = createVersionedRuntime();

		const unconfirmed = await ui.dispatcher.dispatch("action.object.version.restore", {
			...stage7Context,
			input: { versionId },
		});
		expect(unconfirmed.tone).toBe("warning");
		expect(unconfirmed.message).toContain("confirmation");
		expect(ui.library.get("palette", id)?.name).toBe("v2");

		const confirmed = await ui.dispatcher.dispatch("action.object.version.restore", {
			...stage7Context,
			input: { versionId, confirmed: true },
		});
		expect(confirmed.tone).toBe("success");
		expect(ui.library.get("palette", id)?.name).toBe("v1");
	});

	it("versions overlay requires the two-step confirmation before dispatching version.restore", async () => {
		const { ui, id } = createVersionedRuntime();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const history = buttonByLabel(ui.root, "Version history");
		if (!history) throw new Error("version history button is not rendered");
		history.dispatch("click");
		await flush();

		const overlay = findByAttr(ui.root, "data-esds-object-versions-overlay", "true");
		if (!overlay) throw new Error("versions overlay did not open");
		const row = findAll(
			ui.root,
			(el) => Boolean(el.getAttribute("data-esds-object-version")) && el.tagName === "DIV",
		)[0];
		if (!row) throw new Error("version row is not rendered");
		const restoreButton = findAll(row, (el) => el.tagName === "BUTTON")[0];
		if (!restoreButton) throw new Error("restore button is not rendered");

		restoreButton.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("v2");
		const confirmButton = buttonByLabel(ui.root, "Восстановить");
		expect(confirmButton).not.toBeNull();
		expect(buttonByLabel(ui.root, "Отмена")).not.toBeNull();

		buttonByLabel(ui.root, "Отмена")!.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("v2");
		expect(buttonByLabel(ui.root, "Восстановить")).toBeNull();

		const rowAgain = findByAttr(
			ui.root,
			"data-esds-object-version",
			ui.library.listObjectVersions("palette", id)[0]!.id,
		)!;
		const restoreAgain = findAll(rowAgain, (el) => el.tagName === "BUTTON")[0]!;
		restoreAgain.dispatch("click");
		await flush();
		buttonByLabel(ui.root, "Восстановить")!.dispatch("click");
		await flush();
		expect(ui.library.get("palette", id)?.name).toBe("v1");
	});
});
