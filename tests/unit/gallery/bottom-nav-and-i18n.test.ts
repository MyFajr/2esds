import { describe, expect, it, vi } from "vitest";
import { RU } from "../../../src/features/shared-ui/i18n-ru";
import {
	buttonByLabel,
	createUiRuntime,
	findAll,
	findByAttr,
	flush,
} from "../../helpers/ui-harness";
import { buildUiStylesheet } from "../../../src/features/shared-ui/stylesheet";

describe("Gallery UX — bottom navigation and Russian i18n", () => {
	it("renders a semantic navigation landmark with five Russian destinations", () => {
		const ui = createUiRuntime();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const nav = findByAttr(ui.root, "aria-label", "Основная навигация");
		expect(nav).not.toBeNull();
		expect(nav?.tagName).toBe("NAV");
		expect(findByAttr(ui.root, "role", "tablist")).toBeNull();
		for (const id of ["palettes", "backgrounds", "favorites", "recents", "menu"]) {
			expect(findByAttr(ui.root, "data-esds-nav-tab", id)).not.toBeNull();
		}
		expect(ui.root.textContent).toContain(RU.navPalettes);
		expect(ui.root.textContent).toContain(RU.navBackgrounds);
		expect(ui.root.textContent).toContain(RU.navFavorites);
		expect(ui.root.textContent).toContain(RU.navRecents);
		expect(ui.root.textContent).toContain(RU.navMenu);
	});

	it("home screen uses Russian chrome labels", () => {
		const ui = createUiRuntime();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.textContent).toContain(RU.libraryHome);
		expect(ui.root.textContent).toContain(RU.paletteLibrary);
		expect(ui.root.textContent).toContain(RU.backgroundLibrary);
		expect(ui.root.textContent).toContain(RU.importBundleZip);
		expect(ui.root.textContent).not.toContain(RU.importZip);
		expect(ui.root.textContent).not.toContain("Palette Library");
		expect(ui.root.textContent).not.toContain("Library Home");
	});

	it("Home ZIP import dispatches the full-bundle action", async () => {
		const ui = createUiRuntime();
		const dispatch = vi.spyOn(ui.dispatcher, "dispatch");
		buttonByLabel(ui.root, RU.importBundleZip)!.dispatch("click");
		await flush();
		expect(dispatch.mock.calls[0]?.[0]).toBe("action.import.bundle");
		dispatch.mockRestore();
	});

	it("keeps the active library navigation item selected on nested screens", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("details-preview", {
			libraryKind: "palette",
			focusedItemId: "palette-nested",
			retainReturn: true,
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(
			findByAttr(ui.root, "aria-current", "page")?.getAttribute("data-esds-nav-tab"),
		).toBe("palettes");

		ui.nav.navigate("details-preview", {
			libraryKind: "background",
			focusedItemId: "background-nested",
			retainReturn: true,
		});
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(
			findByAttr(ui.root, "aria-current", "page")?.getAttribute("data-esds-nav-tab"),
		).toBe("backgrounds");
	});

	it("favorites tab navigates to favorites destination", async () => {
		const ui = createUiRuntime();
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const fav = findByAttr(ui.root, "data-esds-nav-tab", "favorites");
		expect(fav).not.toBeNull();
		fav!.dispatch("click");
		await flush();
		expect(ui.nav.getState().destination).toBe("favorites");
	});

	it("palette library shows Russian title and search", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(ui.root.textContent).toContain(RU.paletteLibrary);
		expect(ui.root.textContent).toContain(RU.search);
		expect(ui.root.textContent).toContain(RU.filters);
	});
	it("marks the current destination with aria-current instead of aria-selected", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("palette-library", { libraryKind: "palette" });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		const current = findByAttr(ui.root, "aria-current", "page");
		expect(current?.getAttribute("data-esds-nav-tab")).toBe("palettes");
		expect(findByAttr(ui.root, "aria-selected", "true")).toBeNull();
	});

	it("switches the navigation into tablet rail and desktop drawer layouts by available width", () => {
		const css = buildUiStylesheet();
		expect(css).toContain("@container esds-ui (min-width:600px) and (max-width:839px)");
		expect(css).toContain("@container esds-ui (min-width:840px)");
		expect(css).toContain(".esds-gallery-shell{flex-direction:row");
		expect(css).toContain("width:5.25rem");
		expect(css).toContain("width:14rem");
	});

	it("menu exposes Palette, Background and mixed-package imports plus backup controls", () => {
		const ui = createUiRuntime();
		ui.nav.navigate("settings-help", { retainReturn: true });
		ui.renderer.render(ui.root as unknown as HTMLElement);
		expect(buttonByLabel(ui.root, RU.importPaletteZip)).not.toBeNull();
		expect(buttonByLabel(ui.root, RU.importBackgroundZip)).not.toBeNull();
		expect(buttonByLabel(ui.root, RU.importBundleZip)).not.toBeNull();
		expect(buttonByLabel(ui.root, RU.backupCreate)).not.toBeNull();
		expect(buttonByLabel(ui.root, RU.backupRestorePreview)).not.toBeNull();
		expect(findAll(ui.root, (el) => el.id === "esds-settings-library-kind")).toHaveLength(1);
	});

	it("backup restore requires a preview and explicit UI confirmation before replacing data", async () => {
		const ui = createUiRuntime();
		const created = ui.library.createPalette({ name: "Before backup" });
		expect(created.ok).toBe(true);
		if (!created.ok || !created.value) throw new Error("palette fixture failed");
		await ui.session.afterMutation();
		ui.nav.navigate("settings-help", { retainReturn: true });
		ui.renderer.render(ui.root as unknown as HTMLElement);

		buttonByLabel(ui.root, RU.backupCreate)!.dispatch("click");
		await flush();
		const changed = ui.library.update("palette", created.value.id, created.value.revision, {
			name: "After backup",
		});
		expect(changed.ok).toBe(true);
		await ui.session.afterMutation();

		buttonByLabel(ui.root, RU.backupRestorePreview)!.dispatch("click");
		await flush();
		await flush();
		expect(findByAttr(ui.root, "data-esds-backup-restore-confirm", "true")).not.toBeNull();
		buttonByLabel(ui.root, RU.backupRestoreConfirm)!.dispatch("click");
		await flush();
		await flush();
		expect(ui.library.get("palette", created.value.id)?.name).toBe("Before backup");
	});
});
