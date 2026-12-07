import { describe, expect, it } from "vitest";
import {
	createZipImportBudget,
	decodeLibraryZip,
} from "../../../src/features/persistence/zip-container";

const encoder = new TextEncoder();

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (const byte of bytes) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit += 1) {
			crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function write16(view: DataView, offset: number, value: number): void {
	view.setUint16(offset, value, true);
}
function write32(view: DataView, offset: number, value: number): void {
	view.setUint32(offset, value >>> 0, true);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
	const size = parts.reduce((total, part) => total + part.length, 0);
	const result = new Uint8Array(size);
	let offset = 0;
	for (const part of parts) {
		result.set(part, offset);
		offset += part.length;
	}
	return result;
}

/** Minimal STORE-only ZIP writer used to feed arbitrary entry names to the decoder. */
function buildStoredZip(names: readonly string[], payload: Uint8Array): Uint8Array {
	const chunks: Uint8Array[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	const checksum = crc32(payload);
	for (const name of names) {
		const nameBytes = encoder.encode(name);
		const local = new Uint8Array(30 + nameBytes.length);
		const localView = new DataView(local.buffer);
		write32(localView, 0, 0x04034b50);
		write16(localView, 4, 20);
		write16(localView, 6, 0x0800);
		write16(localView, 8, 0);
		write32(localView, 14, checksum);
		write32(localView, 18, payload.length);
		write32(localView, 22, payload.length);
		write16(localView, 26, nameBytes.length);
		local.set(nameBytes, 30);
		const entry = new Uint8Array(46 + nameBytes.length);
		const centralView = new DataView(entry.buffer);
		write32(centralView, 0, 0x02014b50);
		write16(centralView, 4, 20);
		write16(centralView, 6, 20);
		write16(centralView, 8, 0x0800);
		write16(centralView, 10, 0);
		write32(centralView, 16, checksum);
		write32(centralView, 20, payload.length);
		write32(centralView, 24, payload.length);
		write16(centralView, 28, nameBytes.length);
		write32(centralView, 42, offset);
		entry.set(nameBytes, 46);
		chunks.push(local, payload.slice());
		central.push(entry);
		offset += local.length + payload.length;
	}
	const centralBytes = concat(central);
	const end = new Uint8Array(22);
	const endView = new DataView(end.buffer);
	write32(endView, 0, 0x06054b50);
	write16(endView, 8, names.length);
	write16(endView, 10, names.length);
	write32(endView, 12, centralBytes.length);
	write32(endView, 16, offset);
	return concat([...chunks, centralBytes, end]);
}

/** Mirrors the decoder's entry-name rejection criteria for fuzz classification. */
function isUnsafeEntryName(name: string): boolean {
	const normalized = name.endsWith("/") ? name.slice(0, -1) : name;
	return (
		normalized.length === 0 ||
		normalized.startsWith("/") ||
		normalized.split("/").some((part) => part === ".." || part === "." || part.length === 0) ||
		normalized.includes("\\") ||
		/^[a-zA-Z]:/.test(normalized)
	);
}

const HOSTILE_NAMES = [
	"../escape.json",
	"../../escape.json",
	"records/../../../escape.json",
	"/absolute/path.json",
	"\\absolute\\path.json",
	"C:\\evil.json",
	"c:/evil.json",
	"dir\\file.json",
	"./manifest.json",
	"records/../manifest.json",
	"a//b.json",
	"..",
	".",
	"/",
	"\\",
	"dir/..\\evil.json",
];

const SAFE_UNICODE_NAMES = [
	"records/palette/палитра.json",
	"палитра/背景.json",
	"records/palette/🧩-emoji.json",
	"records/palette/Ωμέγα.json",
];

describe("ZIP entry-name guard (property-based fuzz)", () => {
	it("rejects every classic hostile path shape with ZIP_PATH", async () => {
		for (const name of HOSTILE_NAMES) {
			const decoded = await decodeLibraryZip(buildStoredZip([name], new Uint8Array(0)));
			expect(decoded, name).toMatchObject({ ok: false, code: "ZIP_PATH" });
		}
	});

	it("rejects duplicate entry names with ZIP_PATH", async () => {
		const decoded = await decodeLibraryZip(
			buildStoredZip(["manifest.json", "manifest.json"], new Uint8Array(0)),
		);
		expect(decoded).toMatchObject({ ok: false, code: "ZIP_PATH" });
	});

	it("never throws and always returns a typed failure across the seeded fuzz corpus", async () => {
		const tokens = [
			"..",
			".",
			"/",
			"\\",
			"C:",
			"records",
			"packs",
			"manifest.json",
			"recents.json",
			"%2e%2e",
			"..\\",
			"палитра",
			"背景",
			"🧩",
			"Ωμέγα",
			"a",
			"b.json",
		];
		let state = 0x2e5d5d03 >>> 0;
		const next = () => {
			state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
			return state / 0x100000000;
		};
		for (let iteration = 0; iteration < 400; iteration += 1) {
			const nameLength = 1 + Math.floor(next() * 3);
			const parts: string[] = [];
			for (let index = 0; index < nameLength; index += 1) {
				parts.push(tokens[Math.floor(next() * tokens.length)] ?? "a");
			}
			const name = parts.join("/");
			const decoded = await decodeLibraryZip(
				buildStoredZip([name], new Uint8Array(0)),
				createZipImportBudget(),
			);
			expect(decoded.ok, name).toBe(false);
			if (decoded.ok) continue;
			expect(typeof decoded.code, name).toBe("string");
			expect(decoded.message.length, name).toBeGreaterThan(0);
			if (isUnsafeEntryName(name)) {
				expect(decoded.code, name).toBe("ZIP_PATH");
			} else {
				expect(decoded.code, name).not.toBe("ZIP_PATH");
			}
		}
	});

	it("accepts safe unicode names as ordinary missing-manifest archives", async () => {
		for (const name of SAFE_UNICODE_NAMES) {
			const decoded = await decodeLibraryZip(buildStoredZip([name], new Uint8Array(0)));
			expect(decoded.ok, name).toBe(false);
			if (!decoded.ok) expect(decoded.code, name).toBe("ZIP_MANIFEST");
		}
	});

	it("keeps classifying hostile names when mixed into an otherwise valid entry list", async () => {
		const names = ["records/palette/x.json", "packs/../../evil.zip", "recents.json"];
		const decoded = await decodeLibraryZip(buildStoredZip(names, new Uint8Array(0)));
		expect(decoded).toMatchObject({ ok: false, code: "ZIP_PATH" });
	});
});
