import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readPluginSource(): string {
	return readFileSync(
		join(__dirname, "..", "..", "src", "app", "lifecycle", "plugin.ts"),
		"utf8",
	);
}

describe("package D plugin wiring", () => {
	it("constructs NoteStylingService before registering navigation actions", () => {
		const source = readPluginSource();
		const construction = source.indexOf("new NoteStylingService(");
		const registration = source.indexOf("registerNavigationActions(");
		expect(construction).toBeGreaterThan(-1);
		expect(registration).toBeGreaterThan(-1);
		expect(construction).toBeLessThan(registration);
	});

	it("passes the constructed NoteStylingService into registerNavigationActions", () => {
		const source = readPluginSource();
		const registration = source.indexOf("registerNavigationActions(");
		expect(registration).toBeGreaterThan(-1);
		const callArgs = source.slice(registration, source.indexOf(");", registration));
		expect(callArgs).toContain("this.noteStyling");
		expect(callArgs).not.toContain("?? undefined");
	});

	it("persists the verified migration backup before interrupted-import recovery", () => {
		const source = readPluginSource();
		const backupPreparation = source.indexOf("const prepared = await saveLibraryToPluginData(");
		const recovery = source.indexOf("recoverInterruptedImport(this.library");
		expect(backupPreparation).toBeGreaterThan(-1);
		expect(recovery).toBeGreaterThan(-1);
		expect(backupPreparation).toBeLessThan(recovery);
		expect(source.slice(0, recovery)).toContain("migrationBackup = candidate");
	});

	it("wires device-class effect budgets into the actual Obsidian styling controller", () => {
		const source = readPluginSource();
		expect(source).toContain("Platform.isAndroidApp");
		expect(source).toContain('budgetForDevice(Platform.isAndroidApp ? "android" : "desktop")');
		expect(source).toContain("maxBackgroundLayers: deviceEffectBudget.maxLayers");
		expect(source).toContain("maxEffectCostUnits: deviceEffectBudget.maxCostUnits");
	});

	it("reveals the existing or newly created library leaf and reports open failures", () => {
		const source = readPluginSource();
		expect(source).toContain("workspace.getLeavesOfType(ESDS_VIEW_TYPE)");
		expect(source).toContain("workspace.revealLeaf(leaf)");
		expect(source).toContain("workspace.getLeaf(true)");
		expect(source).not.toContain("workspace.getRightLeaf(false)");
		expect(source).toContain("2ESDS could not open its library view");
		expect(source).toContain('id: "esds-open-main"');
	});
});
