import { describe, expect, it } from "vitest";
import { ACTION_RECORDS } from "../../src/features/actions/canonical-registry";
import { ActionDispatcher } from "../../src/features/actions/dispatcher";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../src/features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../src/features/editors/editor-session";
import { NavigationController } from "../../src/features/navigation/navigation-controller";
import { registerNavigationActions } from "../../src/features/navigation/register-actions";
import { SelectionModel } from "../../src/features/selection/selection-model";

describe("Stage 6 handler coverage", () => {
	it("registers a handler for every minStage<=6 canonical action", () => {
		const dispatcher = new ActionDispatcher();
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			new MemoryCatalogRepository(createDemoCatalogSeed()),
			new SelectionModel(),
			new EditorSession(),
		);
		const stage6 = ACTION_RECORDS.filter((record) => record.minStage <= 6);
		const missing = stage6.filter((record) => !dispatcher.hasHandler(record.id));
		expect(missing.map((record) => record.id)).toEqual([]);
		expect(stage6.length).toBeGreaterThan(80);
	});

	it("keeps Stage 7 actions without handlers under stageCeiling 6", async () => {
		const dispatcher = new ActionDispatcher();
		registerNavigationActions(
			dispatcher,
			new NavigationController(),
			new MemoryCatalogRepository(createDemoCatalogSeed()),
			new SelectionModel(),
			new EditorSession(),
		);
		const result = await dispatcher.dispatch("action.import.palette", {
			hasPaletteSelection: false,
			hasBackgroundSelection: false,
			canApplyPreview: false,
			stageCeiling: 6,
		});
		expect(result.tone).toBe("warning");
		expect(result.message.toLowerCase()).toContain("stage 7");
	});
});
