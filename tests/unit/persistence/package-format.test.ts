import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	buildLibraryPackage,
	parseLibraryPackage,
	zipContainerStatus,
} from "../../../src/features/persistence/package-format";

describe("library package format", () => {
	it("builds and parses a logical package with integrity entries", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		repo.createBackground({ name: "B1" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		expect(pkg.manifest.entries.length).toBe(2);
		const parsed = parseLibraryPackage(pkg);
		expect(parsed.ok).toBe(true);
	});

	it("detects integrity mismatch", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		const tampered = {
			...pkg,
			records: pkg.records.map((record) =>
				record.kind === "palette" ? { ...record, name: "Hacked" } : record,
			),
		};
		const parsed = parseLibraryPackage(tampered);
		expect(parsed.ok).toBe(false);
	});

	it("reports ZIP container not implemented without approved dependency", () => {
		expect(zipContainerStatus().implemented).toBe(false);
	});
});

describe("package includes categories", () => {
	it("manifest entries cover category records", () => {
		const repo = new MemoryLibraryRepository();
		repo.createCategory({ name: "Cat", ownerKind: "palette" });
		repo.createPalette({ name: "P" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		expect(pkg.manifest.entries.some((e) => e.type === "category")).toBe(true);
		expect(pkg.records.some((r) => r.kind === "category")).toBe(true);
	});
});
