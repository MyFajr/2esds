import { describe, expect, it } from "vitest";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import type { ActionContext } from "../../src/features/actions/types";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { ActivityLog } from "../../src/features/persistence/activity-log";
import { MemoryLibraryRepository } from "../../src/features/persistence/library-repository";
import { LibrarySession } from "../../src/features/persistence/library-session";
import { buildUiStylesheet } from "../../src/features/shared-ui/stylesheet";
import { SelectionModel } from "../../src/features/selection/selection-model";

const CONTEXT: ActionContext = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7,
};

function createRuntime() {
	const dispatcher = new ActionDispatcher();
	const navigation = new NavigationController();
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
	const session = new LibrarySession(library, catalogs, {
		loadData: async () => null,
		saveData: async () => {},
	});
	registerNavigationActions(
		dispatcher,
		navigation,
		catalogs,
		new SelectionModel(),
		new EditorSession(),
		library,
		session,
		new ActivityLog(),
	);
	return { dispatcher, navigation };
}

describe("package E UI reconciliation", () => {
	it("reports deferred hotkey configuration as unavailable, not as silent success", async () => {
		const { dispatcher } = createRuntime();
		const result = await dispatcher.dispatch("action.settings.hotkey.configure", CONTEXT);
		expect(result.tone).toBe("warning");
		expect(result.message.toLowerCase()).toContain("host");
	});

	it("keeps the Android compact sheet clear of the home indicator via safe-area insets", () => {
		const stylesheet = buildUiStylesheet();
		expect(stylesheet).toContain("env(safe-area-inset-bottom");
	});

	it("keeps 48px minimum touch targets for Android", () => {
		const stylesheet = buildUiStylesheet();
		expect(stylesheet).toContain("min-height:var(--esds-ui-target-min)");
		expect(stylesheet).toContain("--esds-ui-target-min:48px");
	});

	it("category chips meet minimum touch target via design tokens", () => {
		const stylesheet = buildUiStylesheet();
		expect(stylesheet).toContain(".esds-category-chip{");
		expect(stylesheet).toContain("min-height:var(--esds-ui-target-min)");
		expect(stylesheet).toContain('data-esds-density="compact"] .esds-category-chip');
		expect(stylesheet).toContain('data-esds-density="large"] .esds-category-chip');
	});

	it("wires preview example actions end-to-end through the navigation state", async () => {
		const { dispatcher, navigation } = createRuntime();
		const next = await dispatcher.dispatch("action.preview.next", CONTEXT);
		expect(next.tone).toBe("success");
		expect(navigation.getState().previewExampleId).toBe("esds-headings");

		const previous = await dispatcher.dispatch("action.preview.previous", CONTEXT);
		expect(previous.tone).toBe("success");
		expect(navigation.getState().previewExampleId).toBe("esds-full");

		const set = await dispatcher.dispatch("action.preview.example.set", {
			...CONTEXT,
			input: { exampleId: "esds-blank" },
		});
		expect(set.tone).toBe("success");
		expect(navigation.getState().previewExampleId).toBe("esds-blank");

		const invalid = await dispatcher.dispatch("action.preview.example.set", {
			...CONTEXT,
			input: { exampleId: "not-an-example" },
		});
		expect(invalid.tone).toBe("warning");
	});
});
