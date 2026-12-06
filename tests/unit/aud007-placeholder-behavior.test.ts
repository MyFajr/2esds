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
import { SelectionModel } from "../../src/features/selection/selection-model";

const STAGE6_CONTEXT: ActionContext = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 6,
};

function createRuntime() {
	const dispatcher = new ActionDispatcher();
	const navigation = new NavigationController();
	const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
	registerNavigationActions(
		dispatcher,
		navigation,
		catalogs,
		new SelectionModel(),
		new EditorSession(),
	);
	return { dispatcher, navigation, catalogs };
}

describe("AUD-007 filter actions", () => {
	it("action.filter.open toggles real filter panel state", async () => {
		const { dispatcher, navigation } = createRuntime();
		const opened = await dispatcher.dispatch("action.filter.open", STAGE6_CONTEXT);
		expect(opened.tone).toBe("success");
		expect(navigation.getState().filterPanelOpen).toBe(true);
		const closed = await dispatcher.dispatch("action.filter.open", STAGE6_CONTEXT);
		expect(closed.tone).toBe("success");
		expect(navigation.getState().filterPanelOpen).toBe(false);
	});

	it("action.filter.set applies a supported filter and the catalog honors it", async () => {
		const { dispatcher, navigation, catalogs } = createRuntime();
		const result = await dispatcher.dispatch("action.filter.set", {
			...STAGE6_CONTEXT,
			input: { field: "favoritesOnly", value: true },
		});
		expect(result.tone).toBe("success");
		expect(navigation.getState().filterFavoritesOnly).toBe(true);
		const total = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
		}).totalCount;
		const filtered = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 50,
			favoritesOnly: true,
		}).totalCount;
		expect(filtered).toBeLessThan(total);
		expect(filtered).toBeGreaterThan(0);
	});

	it("action.filter.set rejects unknown fields and non-boolean values", async () => {
		const { dispatcher, navigation } = createRuntime();
		const unknownField = await dispatcher.dispatch("action.filter.set", {
			...STAGE6_CONTEXT,
			input: { field: "color", value: true },
		});
		expect(unknownField.tone).toBe("warning");
		const badValue = await dispatcher.dispatch("action.filter.set", {
			...STAGE6_CONTEXT,
			input: { field: "favoritesOnly", value: "yes" },
		});
		expect(badValue.tone).toBe("warning");
		expect(navigation.getState().filterFavoritesOnly).toBe(false);
		expect(navigation.getState().filterRecentsOnly).toBe(false);
	});

	it("action.filter.reset clears applied filters", async () => {
		const { dispatcher, navigation } = createRuntime();
		await dispatcher.dispatch("action.filter.set", {
			...STAGE6_CONTEXT,
			input: { field: "recentsOnly", value: true },
		});
		expect(navigation.getState().filterRecentsOnly).toBe(true);
		const result = await dispatcher.dispatch("action.filter.reset", STAGE6_CONTEXT);
		expect(result.tone).toBe("success");
		expect(navigation.getState().filterRecentsOnly).toBe(false);
		expect(navigation.getState().filterFavoritesOnly).toBe(false);
	});
});

describe("AUD-007 editor validation details", () => {
	it("action.editor.validation.toggle-details toggles the details state", async () => {
		const { dispatcher, navigation } = createRuntime();
		const shown = await dispatcher.dispatch(
			"action.editor.validation.toggle-details",
			STAGE6_CONTEXT,
		);
		expect(shown.tone).toBe("success");
		expect(navigation.getState().validationDetailsOpen).toBe(true);
		const hidden = await dispatcher.dispatch(
			"action.editor.validation.toggle-details",
			STAGE6_CONTEXT,
		);
		expect(hidden.tone).toBe("success");
		expect(navigation.getState().validationDetailsOpen).toBe(false);
	});
});

describe("AUD-007 preview scale", () => {
	it("action.preview.scale.set applies a supported scale", async () => {
		const { dispatcher, navigation } = createRuntime();
		const result = await dispatcher.dispatch("action.preview.scale.set", {
			...STAGE6_CONTEXT,
			input: { scale: 1.5 },
		});
		expect(result.tone).toBe("success");
		expect(navigation.getState().previewScale).toBe(1.5);
	});

	it("action.preview.scale.set rejects unsupported scales without state change", async () => {
		const { dispatcher, navigation } = createRuntime();
		for (const scale of [0.3, 3, "2", null]) {
			const result = await dispatcher.dispatch("action.preview.scale.set", {
				...STAGE6_CONTEXT,
				input: { scale },
			});
			expect(result.tone).toBe("warning");
		}
		expect(navigation.getState().previewScale).toBe(1);
	});
});

describe("AUD-007 diagnostics copy-report", () => {
	it("warns and copies nothing when the clipboard bridge is unavailable", async () => {
		const { dispatcher } = createRuntime();
		const original = navigator.clipboard;
		Object.defineProperty(navigator, "clipboard", {
			value: undefined,
			configurable: true,
		});
		try {
			const result = await dispatcher.dispatch(
				"action.diagnostics.copy-report",
				STAGE6_CONTEXT,
			);
			expect(result.tone).toBe("warning");
			expect(result.message).toContain("Clipboard access is unavailable");
		} finally {
			Object.defineProperty(navigator, "clipboard", {
				value: original,
				configurable: true,
			});
		}
	});

	it("copies a sanitized counts-only report through the clipboard bridge", async () => {
		const { dispatcher } = createRuntime();
		const written: string[] = [];
		Object.defineProperty(navigator, "clipboard", {
			value: { writeText: async (text: string) => void written.push(text) },
			configurable: true,
		});
		try {
			const result = await dispatcher.dispatch(
				"action.diagnostics.copy-report",
				STAGE6_CONTEXT,
			);
			expect(result.tone).toBe("success");
			expect(written).toHaveLength(1);
			const report = written[0] ?? "";
			expect(report).toContain("2ESDS diagnostics report");
			expect(report).toContain("schemaVersion: 2");
			expect(report).toMatch(/records: \d+/);
			expect(report).not.toMatch(/path=|token|secret/i);
		} finally {
			Object.defineProperty(navigator, "clipboard", {
				value: undefined,
				configurable: true,
			});
		}
	});
});
