import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { buildLibraryPackage } from "../../../src/features/persistence/package-format";
import {
	decodeLibraryZip,
	encodeLibraryZip,
} from "../../../src/features/persistence/zip-container";

function packageFixture() {
	const library = new MemoryLibraryRepository();
	library.createPalette({ name: "Русский / English" });
	library.createCategory({ name: "Category", ownerKind: "palette" });
	return buildLibraryPackage(library.exportSnapshot().records, library.listRecents());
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

	it("rejects truncated archives", async () => {
		const encoded = await encodeLibraryZip(packageFixture());
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes.slice(0, 12));
		expect(decoded.ok).toBe(false);
	});
});
