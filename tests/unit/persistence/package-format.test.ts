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

	it("rejects a manifest that omits a payload record", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		const malformed = {
			...pkg,
			manifest: { ...pkg.manifest, entries: [] },
		};
		expect(parseLibraryPackage(malformed)).toMatchObject({
			ok: false,
			code: "MANIFEST_ENTRIES",
		});
	});

	it("rejects a manifest entry whose path does not match its record", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		const malformed = {
			...pkg,
			manifest: {
				...pkg.manifest,
				entries: pkg.manifest.entries.map((entry) => ({
					...entry,
					relativePath: "../outside.json",
				})),
			},
		};
		expect(parseLibraryPackage(malformed)).toMatchObject({
			ok: false,
			code: "MANIFEST_MISMATCH",
		});
	});

	it("rejects duplicate payload records of the same kind and ID", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		const record = pkg.records[0];
		const malformed = {
			...pkg,
			records: [record, record],
		};
		expect(parseLibraryPackage(malformed)).toMatchObject({
			ok: false,
			code: "MANIFEST_ENTRIES",
		});
	});

	it("rejects malformed recent-event payloads", () => {
		const repo = new MemoryLibraryRepository();
		const pkg = buildLibraryPackage(repo.exportSnapshot().records, []);
		const malformed = {
			...pkg,
			recents: [{ id: "evt-1", recordId: "p-1", kind: "palette", eventType: "open", at: "yesterday" }],
		};
		expect(parseLibraryPackage(malformed)).toMatchObject({
			ok: false,
			code: "RECENTS_SHAPE",
		});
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
