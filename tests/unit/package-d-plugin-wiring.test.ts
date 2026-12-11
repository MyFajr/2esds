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

	it(
		"persists the verified migration backup before interrupted-import recovery",
		() => {
			const source = readPluginSource();
			const backupPreparation = source.indexOf(
				"const prepared = await saveLibraryToPluginData(",
			);
			const recovery = source.indexOf(
				"recoverInterruptedImport(this.library",
			);
			expect(backupPreparation).toBeGreaterThan(-1);
			expect(recovery).toBeGreaterThan(-1);
			expect(backupPreparation).toBeLessThan(recovery);
			expect(source.slice(0, recovery)).toContain("migrationBackup = candidate");
		},
	);
});