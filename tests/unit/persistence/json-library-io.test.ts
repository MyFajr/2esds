import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	MemoryFileSystem,
	atomicWriteText,
	parseSnapshot,
	serializeSnapshot,
} from "../../../src/features/persistence/json-library-io";

describe("json library IO", () => {
	it("round-trips a repository snapshot", () => {
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "P1" });
		repo.createBackground({ name: "B1" });
		const raw = serializeSnapshot(repo.exportSnapshot());
		const parsed = parseSnapshot(raw);
		expect(parsed.ok).toBe(true);
		if (!parsed.ok) return;
		const other = new MemoryLibraryRepository();
		const result = other.importSnapshot(parsed.value, "replace");
		expect(result.ok).toBe(true);
		expect(other.list("palette")).toHaveLength(1);
		expect(other.list("background")).toHaveLength(1);
	});

	it("rejects snapshots with malformed records or recent events", () => {
		expect(
			parseSnapshot(
				JSON.stringify({
					schemaVersion: 1,
					records: [{ kind: "palette", id: "broken" }],
					recents: [
						{
							id: "evt",
							recordId: "p",
							kind: "palette",
							eventType: "open",
							at: "now",
						},
					],
				}),
			),
		).toMatchObject({ ok: false, code: "RECORD_SHAPE" });
		expect(
			parseSnapshot(
				JSON.stringify({
					schemaVersion: 1,
					records: [],
					recents: [
					{
						id: "evt",
						recordId: "p",
						kind: "palette",
						eventType: "open",
						at: "now",
					},
				],
				}),
			),
		).toMatchObject({ ok: false, code: "RECENTS_SHAPE" });
	});

	it("rejects malformed JSON and future schema", () => {
		expect(parseSnapshot("{").ok).toBe(false);
		expect(
			parseSnapshot(JSON.stringify({ schemaVersion: 99, records: [], recents: [] })).ok,
		).toBe(false);
	});

	it("performs atomic write via temp rename", async () => {
		const fs = new MemoryFileSystem();
		const result = await atomicWriteText("library.json", '{"ok":true}\n', fs);
		expect(result.ok).toBe(true);
		expect(fs.read("library.json")).toContain("ok");
		expect([...fs.files.keys()].some((key) => key.endsWith(".tmp"))).toBe(false);
	});
});
