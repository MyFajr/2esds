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

	it("persists a pre-migration backup before interrupted-operation recovery", () => {
		const source = readPluginSource();
		const backupPreparation = source.indexOf(
			"A schema migration's original snapshot must become durable before",
		);
		const recovery = source.indexOf("recoverInterruptedImport(this.library, this.journal");
		expect(backupPreparation).toBeGreaterThan(-1);
		expect(recovery).toBeGreaterThan(-1);
		expect(backupPreparation).toBeLessThan(recovery);
		expect(source.slice(backupPreparation, recovery)).toContain(
			"saveLibraryToPluginData(",
		);
		expect(source.lastIndexOf("if (this.libraryLoadOk", recovery)).toBeGreaterThan(
			backupPreparation,
		);
	});

	it("passes the constructed NoteStylingService into registerNavigationActions", () => {
		const source = readPluginSource();
		const registration = source.indexOf("registerNavigationActions(");
		expect(registration).toBeGreaterThan(-1);
		const callArgs = source.slice(registration, source.indexOf(");", registration));
		expect(callArgs).toContain("this.noteStyling");
		expect(callArgs).not.toContain("?? undefined");
	});
});
