/**
 * Mandatory ZIP matrix from ANDROID_0.1.2_CRITICAL_FIXES_SPEC §4.
 */
import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	buildLibraryPackage,
	parseLibraryPackage,
	utf8ByteLength,
} from "../../../src/features/persistence/package-format";
import {
	decodeLibraryZip,
	encodeLibraryZip,
} from "../../../src/features/persistence/zip-container";
import { prepareLibraryPackage } from "../../../src/features/persistence/package-import";

function makeMixed(countPalettes = 1, countBackgrounds = 1, cyrillic = false) {
	const lib = new MemoryLibraryRepository();
	for (let i = 0; i < countPalettes; i += 1) {
		lib.createPalette({
			name: cyrillic ? `Палитра №${i + 1} / Palette` : `Palette ${i + 1}`,
			...(cyrillic ? { notes: "Кириллица и emoji 🎨" } : {}),
		});
	}
	for (let i = 0; i < countBackgrounds; i += 1) {
		lib.createBackground({
			name: cyrillic ? `Фон «Галактика» ${i + 1}` : `Background ${i + 1}`,
		});
	}
	const snap = lib.exportSnapshot();
	return buildLibraryPackage(snap.records, snap.recents, {
		...(snap.preferences ? { preferences: snap.preferences } : {}),
		...(snap.trashRecords ? { trashRecords: snap.trashRecords } : {}),
		...(snap.activityEvents ? { activityEvents: snap.activityEvents } : {}),
	});
}

describe("Mandatory ZIP matrix (ANDROID 0.1.2 critical fixes §4)", () => {
	it("1. ZIP with a single Palette imports cleanly", async () => {
		const pkg = makeMixed(1, 0);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.value.records.filter((r) => r.kind === "palette")).toHaveLength(1);
	});

	it("2. ZIP with a single Background imports cleanly", async () => {
		const pkg = makeMixed(0, 1);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.value.records.filter((r) => r.kind === "background")).toHaveLength(1);
	});

	it("3. ZIP with Palette + Background imports both", async () => {
		const pkg = makeMixed(1, 1);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.value.records.filter((r) => r.kind === "palette")).toHaveLength(1);
		expect(decoded.value.records.filter((r) => r.kind === "background")).toHaveLength(1);
	});

	it("4. ZIP with several Palettes and Backgrounds", async () => {
		const pkg = makeMixed(3, 2);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.value.records.filter((r) => r.kind === "palette")).toHaveLength(3);
		expect(decoded.value.records.filter((r) => r.kind === "background")).toHaveLength(2);
	});

	it("5. Unicode / Cyrillic in names and notes survives round-trip", async () => {
		const pkg = makeMixed(1, 1, true);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		const names = decoded.value.records.map((r) => r.name);
		expect(names.some((n) => n.includes("Палитра"))).toBe(true);
		expect(names.some((n) => n.includes("Галактика"))).toBe(true);
	});

	it("6. Minimal / empty payload is accepted deterministically", async () => {
		const empty = buildLibraryPackage([], []);
		const encoded = await encodeLibraryZip(empty);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded = await decodeLibraryZip(encoded.bytes);
		expect(decoded.ok).toBe(true);
		if (decoded.ok) expect(decoded.value.records).toHaveLength(0);
	});

	it("7. Corrupted ZIP is rejected", async () => {
		const pkg = makeMixed(1, 1);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const tampered = encoded.bytes.slice();
		for (let i = 20; i < 40 && i < tampered.length; i += 1) {
			tampered[i] = (tampered[i] ?? 0) ^ 0xff;
		}
		const decoded = await decodeLibraryZip(tampered);
		expect(decoded.ok).toBe(false);
	});

	it("8. Wrong declared size is rejected", async () => {
		const pkg = makeMixed(1, 1);
		const records = pkg.records;
		const body = JSON.stringify(records[0]);
		const bad = {
			...pkg,
			manifest: {
				...pkg.manifest,
				entries: pkg.manifest.entries.map((e, idx) =>
					idx === 0 ? { ...e, byteSize: utf8ByteLength(body) + 17 } : e,
				),
			},
		};
		const parsed = parseLibraryPackage(bad);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.code).toBe("SIZE_MISMATCH");
	});

	it("9. Wrong integrity token is rejected", async () => {
		const pkg = makeMixed(1, 1);
		const bad = {
			...pkg,
			manifest: {
				...pkg.manifest,
				entries: pkg.manifest.entries.map((e, idx) =>
					idx === 0 ? { ...e, integrityToken: "0".repeat(64) } : e,
				),
			},
		};
		const parsed = parseLibraryPackage(bad);
		expect(parsed.ok).toBe(false);
		if (!parsed.ok) expect(parsed.code).toBe("INTEGRITY");
	});

	it("10. Re-import of the same package is deterministic", async () => {
		const pkg = makeMixed(1, 1);
		const encoded = await encodeLibraryZip(pkg);
		expect(encoded.ok).toBe(true);
		if (!encoded.ok) return;
		const decoded1 = await decodeLibraryZip(encoded.bytes);
		const decoded2 = await decodeLibraryZip(encoded.bytes);
		expect(decoded1.ok && decoded2.ok).toBe(true);
		if (!decoded1.ok || !decoded2.ok) return;
		expect(decoded1.value.records.map((r) => r.id).sort()).toEqual(
			decoded2.value.records.map((r) => r.id).sort(),
		);
		const prepared1 = prepareLibraryPackage(decoded1.value);
		const prepared2 = prepareLibraryPackage(decoded2.value);
		expect(prepared1.ok).toBe(true);
		expect(prepared2.ok).toBe(true);
	});

	it("11. Export → import → export round-trip preserves IDs and names", async () => {
		const original = makeMixed(2, 1, true);
		const encoded1 = await encodeLibraryZip(original);
		expect(encoded1.ok).toBe(true);
		if (!encoded1.ok) return;
		const decoded = await decodeLibraryZip(encoded1.bytes);
		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		const encoded2 = await encodeLibraryZip(decoded.value);
		expect(encoded2.ok).toBe(true);
		if (!encoded2.ok) return;
		const decoded2 = await decodeLibraryZip(encoded2.bytes);
		expect(decoded2.ok).toBe(true);
		if (!decoded2.ok) return;
		expect(decoded2.value.records.map((r) => `${r.kind}:${r.id}`).sort()).toEqual(
			original.records.map((r) => `${r.kind}:${r.id}`).sort(),
		);
		expect(decoded2.value.records.map((r) => r.name).sort()).toEqual(
			original.records.map((r) => r.name).sort(),
		);
	});
});
