import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { buildLibraryPackage } from "../../../src/features/persistence/package-format";
import {
	decodeLibraryZip,
	encodeLibraryZip,
	openNestedLibraryZip,
} from "../../../src/features/persistence/zip-container";

function packageFixture() {
	const library = new MemoryLibraryRepository();
	library.createPalette({ name: "Русский / English" });
	library.createCategory({ name: "Category", ownerKind: "palette" });
	const palette = library.list("palette")[0];
	if (palette) library.trash("palette", palette.id, palette.revision);
	library.setPreferences("palette", { itemSort: "name-asc" });
	const snapshot = library.exportSnapshot();
	return buildLibraryPackage(snapshot.records, snapshot.recents, {
		...(snapshot.preferences ? { preferences: snapshot.preferences } : {}),
		...(snapshot.trashRecords ? { trashRecords: snapshot.trashRecords } : {}),
		...(snapshot.activityEvents ? { activityEvents: snapshot.activityEvents } : {}),
	});
}

describe("Stage 7 zero-dependency ZIP container", () => {
	it("round-trips an ESDS package with UTF-8 payloads and SHA-256", async () => {
		const encoded = await encodeLibraryZip(packageFixture());
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (decoded.ok) {
			expect(decoded.value.records.map((record) => record.name)).toContain(
				"Русский / English",
			);
			expect(decoded.value.preferences).toEqual(packageFixture().preferences);
			expect(decoded.value.trashRecords).toHaveLength(1);
			expect(decoded.value.activityEvents?.length ?? 0).toBeGreaterThan(0);
		}
	});

	it("writes and reads DEFLATE entries incrementally when compression is beneficial", async () => {
		const library = new MemoryLibraryRepository();
		library.createPalette({
			name: "Compressed payload",
			notes: "repeatable-study-content-".repeat(512),
		});
		const encoded = await encodeLibraryZip(
			buildLibraryPackage(library.exportSnapshot().records, []),
		);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const view = new DataView(
			encoded.bytes.buffer,
			encoded.bytes.byteOffset,
			encoded.bytes.byteLength,
		);
		expect(view.getUint16(8, true)).toBe(8);
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (decoded.ok) {
			const record = decoded.value.records.find((item) => item.kind === "palette");
			expect(record?.kind === "palette" ? record.notes.length : 0).toBe(
				"repeatable-study-content-".repeat(512).length,
			);
		}
	});

	it("rejects a tampered archive", async () => {
		const encoded = await encodeLibraryZip(packageFixture());
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const tampered = encoded.bytes.slice();
		const index = Math.floor(tampered.length / 2);
		tampered[index] = (tampered[index] ?? 0) ^ 1;
		const decoded = await decodeLibraryZip(tampered);
		expect(decoded.ok).toBe(false);
	});

	it("rejects a single nested archive above the 16 MiB entry budget", async () => {
		const oversized = new Uint8Array(16 * 1024 * 1024 + 1);
		const result = await encodeLibraryZip(packageFixture(), [
			{ path: "packs/oversized.zip", bytes: oversized },
		]);
		expect(result).toMatchObject({ ok: false, code: "ZIP_ENTRY_SIZE" });
	});

	it("rejects nested archive payloads above the shared 32 MiB memory budget", async () => {
		const nestedArchives = Array.from({ length: 3 }, (_, index) => {
			const bytes = new Uint8Array(11 * 1024 * 1024);
			let state = 0x12345678 + index;
			for (let offset = 0; offset < bytes.length; offset += 1) {
				state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
				bytes[offset] = state >>> 24;
			}
			return { path: `packs/archive-${index}.zip`, bytes };
		});
		const result = await encodeLibraryZip(packageFixture(), nestedArchives);
		expect(result).toMatchObject({ ok: false, code: "ZIP_NESTED_BUDGET" });
	});

	it("writes per-object payload entries and exposes nested ZIPs with shared budgets", async () => {
		const pkg = packageFixture();
		const inner = await encodeLibraryZip(pkg);
		expect(inner.ok).toBe(true);
		if (!inner.ok) return;
		const outer = await encodeLibraryZip(pkg, [
			{ path: "archives/inner.zip", bytes: inner.bytes },
		]);
		expect(outer.ok).toBe(true);
		if (!outer.ok) return;
		expect(new TextDecoder().decode(outer.bytes)).toContain("records/palette/");
		const decoded = await decodeLibraryZip(outer.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.nestedArchives.map((entry) => entry.path)).toContain("archives/inner.zip");
		expect(decoded.budget.nestedArchiveBytes).toBe(inner.bytes.length);
		const nestedBytes = decoded.nestedArchives[0]?.bytes;
		expect(nestedBytes).toBeDefined();
		if (nestedBytes) {
			expect(
				new DataView(
					nestedBytes.buffer,
					nestedBytes.byteOffset,
					nestedBytes.byteLength,
				).getUint32(0, true),
			).toBe(0x04034b50);
		}
		const beforeEntries = decoded.budget.entries;
		const nested = await openNestedLibraryZip(decoded, "archives/inner.zip");
		expect(nested.ok).toBe(true);
		if (nested.ok) {
			expect(nested.depth).toBe(2);
			expect(nested.value.records).toHaveLength(pkg.records.length);
			expect(nested.budget.entries).toBeGreaterThan(beforeEntries);
		}
	});

	it("rejects nested ZIP depth beyond three", async () => {
		const pkg = packageFixture();
		const first = await encodeLibraryZip(pkg);
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		const second = await encodeLibraryZip(pkg, [{ path: "nested-1.zip", bytes: first.bytes }]);
		expect(second.ok).toBe(true);
		if (!second.ok) return;
		const third = await encodeLibraryZip(pkg, [{ path: "nested-2.zip", bytes: second.bytes }]);
		expect(third.ok).toBe(true);
		if (!third.ok) return;
		const root = await encodeLibraryZip(pkg, [{ path: "nested-3.zip", bytes: third.bytes }]);
		expect(root.ok).toBe(true);
		if (!root.ok) return;
		const level1 = await decodeLibraryZip(root.bytes);
		expect(level1.ok).toBe(true);
		if (!level1.ok) return;
		const level2 = await openNestedLibraryZip(level1, "nested-3.zip");
		expect(level2.ok).toBe(true);
		if (!level2.ok) return;
		const level3 = await openNestedLibraryZip(level2, "nested-2.zip");
		expect(level3.ok).toBe(true);
		if (!level3.ok) return;
		const level4 = await openNestedLibraryZip(level3, "nested-1.zip");
		expect(level4.ok).toBe(false);
		if (!level4.ok) expect(level4.code).toBe("ZIP_DEPTH");
	});


	it("returns typed failures for missing or malformed nested ZIP entries and keeps valid siblings usable", async () => {
		const pkg = packageFixture();
		const valid = await encodeLibraryZip(pkg);
		expect(valid.ok).toBe(true);
		if (!valid.ok) return;
		const outer = await encodeLibraryZip(pkg, [
			{ path: "archives/broken.zip", bytes: new Uint8Array(32) },
			{ path: "archives/valid.zip", bytes: valid.bytes },
		]);
		expect(outer.ok).toBe(true);
		if (!outer.ok) return;
		const decoded = await decodeLibraryZip(outer.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;

		const missing = await openNestedLibraryZip(decoded, "archives/missing.zip");
		expect(missing).toMatchObject({ ok: false, code: "ZIP_NESTED_MISSING" });

		const malformed = await openNestedLibraryZip(decoded, "archives/broken.zip");
		expect(malformed).toMatchObject({ ok: false, code: "ZIP_END" });

		const stillUsable = await openNestedLibraryZip(decoded, "archives/valid.zip");
		expect(stillUsable.ok).toBe(true);
		if (stillUsable.ok) {
			expect(stillUsable.depth).toBe(2);
			expect(stillUsable.value.records).toHaveLength(pkg.records.length);
		}
	});

	it("rejects truncated archives", async () => {
		const encoded = await encodeLibraryZip(packageFixture());
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes.slice(0, 12));
		expect(decoded.ok).toBe(false);
	});
});
