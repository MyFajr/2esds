import type { EsdsLibraryPackage } from "./package-format";
import { parseLibraryPackage } from "./package-format";

const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const MAX_ENTRIES = 10_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const MANIFEST_PATH = "manifest.json";
const PACKAGE_PATH = "library.json";

export interface ZipPackageError {
	readonly ok: false;
	readonly code: string;
	readonly message: string;
}
export interface ZipPackageSuccess {
	readonly ok: true;
	readonly bytes: Uint8Array;
}
export interface ParsedZipPackage {
	readonly ok: true;
	readonly value: EsdsLibraryPackage;
}

function fail(code: string, message: string): ZipPackageError {
	return { ok: false, code, message };
}
function write16(view: DataView, offset: number, value: number): void {
	view.setUint16(offset, value, true);
}
function write32(view: DataView, offset: number, value: number): void {
	view.setUint32(offset, value >>> 0, true);
}
function read16(view: DataView, offset: number): number {
	return view.getUint16(offset, true);
}
function read32(view: DataView, offset: number): number {
	return view.getUint32(offset, true);
}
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
async function sha256(bytes: Uint8Array): Promise<string> {
	if (!crypto?.subtle) throw new Error("Web Crypto SHA-256 is unavailable");
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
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
function makeLocal(name: Uint8Array, data: Uint8Array, checksum: number): Uint8Array {
	const header = new Uint8Array(30 + name.length);
	const view = new DataView(header.buffer);
	write32(view, 0, 0x04034b50);
	write16(view, 4, 20);
	write16(view, 6, 0x0800);
	write16(view, 8, 0);
	write16(view, 10, 0);
	write16(view, 12, 0x21);
	write32(view, 14, checksum);
	write32(view, 18, data.length);
	write32(view, 22, data.length);
	write16(view, 26, name.length);
	write16(view, 28, 0);
	header.set(name, 30);
	return concat([header, data]);
}
function makeCentral(
	name: Uint8Array,
	data: Uint8Array,
	checksum: number,
	offset: number,
): Uint8Array {
	const header = new Uint8Array(46 + name.length);
	const view = new DataView(header.buffer);
	write32(view, 0, 0x02014b50);
	write16(view, 4, 20);
	write16(view, 6, 20);
	write16(view, 8, 0x0800);
	write16(view, 10, 0);
	write16(view, 12, 0);
	write16(view, 14, 0x21);
	write32(view, 16, checksum);
	write32(view, 20, data.length);
	write32(view, 24, data.length);
	write16(view, 28, name.length);
	write16(view, 30, 0);
	write16(view, 32, 0);
	write16(view, 34, 0);
	write16(view, 36, 0);
	write32(view, 38, 0);
	write32(view, 42, offset);
	header.set(name, 46);
	return header;
}
function makeEnd(count: number, centralSize: number, centralOffset: number): Uint8Array {
	const bytes = new Uint8Array(22);
	const view = new DataView(bytes.buffer);
	write32(view, 0, 0x06054b50);
	write16(view, 4, 0);
	write16(view, 6, 0);
	write16(view, 8, count);
	write16(view, 10, count);
	write32(view, 12, centralSize);
	write32(view, 16, centralOffset);
	write16(view, 20, 0);
	return bytes;
}

/**
 * Produces a standards-compliant STORE-only ZIP. No third-party code or runtime
 * dependencies are required; SHA-256 is supplied by the platform Web Crypto API.
 */
export async function encodeLibraryZip(
	pkg: EsdsLibraryPackage,
): Promise<ZipPackageSuccess | ZipPackageError> {
	const validated = parseLibraryPackage(pkg);
	if (!validated.ok) return fail(validated.code, validated.message);
	const payload = encoder.encode(JSON.stringify(validated.value));
	if (payload.length > MAX_UNCOMPRESSED_BYTES) {
		return fail("PACKAGE_TOO_LARGE", "Package exceeds the uncompressed size limit");
	}
	const manifest = encoder.encode(
		JSON.stringify({
			format: "2esds-zip",
			version: 1,
			payload: PACKAGE_PATH,
			byteSize: payload.length,
			sha256: await sha256(payload),
		}),
	);
	const files = [
		{ name: MANIFEST_PATH, data: manifest },
		{ name: PACKAGE_PATH, data: payload },
	];
	const local: Uint8Array[] = [];
	const central: Uint8Array[] = [];
	let offset = 0;
	for (const file of files) {
		const name = encoder.encode(file.name);
		const checksum = crc32(file.data);
		const localPart = makeLocal(name, file.data, checksum);
		local.push(localPart);
		central.push(makeCentral(name, file.data, checksum, offset));
		offset += localPart.length;
	}
	const centralBytes = concat(central);
	const bytes = concat([
		...local,
		centralBytes,
		makeEnd(files.length, centralBytes.length, offset),
	]);
	if (bytes.length > MAX_ARCHIVE_BYTES) {
		return fail("ARCHIVE_TOO_LARGE", "ZIP archive exceeds 50 MiB");
	}
	return { ok: true, bytes };
}

interface CentralEntry {
	readonly name: string;
	readonly method: number;
	readonly flags: number;
	readonly checksum: number;
	readonly compressedSize: number;
	readonly uncompressedSize: number;
	readonly localOffset: number;
}
function safeName(name: string): boolean {
	return (
		name.length > 0 &&
		!name.startsWith("/") &&
		!name.startsWith("\\") &&
		!name.split("/").some((part) => part === ".." || part === "." || part.length === 0) &&
		!name.includes("\\") &&
		!/^[a-zA-Z]:/.test(name)
	);
}
function findEnd(view: DataView): number {
	const min = Math.max(0, view.byteLength - 65_557);
	for (let offset = view.byteLength - 22; offset >= min; offset -= 1) {
		if (read32(view, offset) === 0x06054b50) return offset;
	}
	return -1;
}

/** Strict reader for STORE-only ESDS ZIPs; rejects unsupported compression and unsafe paths. */
export async function decodeLibraryZip(
	input: ArrayBuffer | Uint8Array,
): Promise<ParsedZipPackage | ZipPackageError> {
	const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
	if (bytes.length < 22 || bytes.length > MAX_ARCHIVE_BYTES) {
		return fail("ARCHIVE_SIZE", "ZIP size is outside the supported limits");
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const endOffset = findEnd(view);
	if (endOffset < 0) return fail("ZIP_END", "ZIP end record was not found");
	const entryCount = read16(view, endOffset + 10);
	const centralSize = read32(view, endOffset + 12);
	const centralOffset = read32(view, endOffset + 16);
	const commentLength = read16(view, endOffset + 20);
	if (
		read16(view, endOffset + 4) !== 0 ||
		read16(view, endOffset + 6) !== 0 ||
		read16(view, endOffset + 8) !== entryCount ||
		entryCount < 1 ||
		entryCount > MAX_ENTRIES ||
		endOffset + 22 + commentLength !== bytes.length ||
		centralOffset + centralSize !== endOffset
	) {
		return fail("ZIP_DIRECTORY", "ZIP directory metadata is invalid");
	}
	let cursor = centralOffset;
	let totalSize = 0;
	const entries = new Map<string, CentralEntry>();
	try {
		for (let index = 0; index < entryCount; index += 1) {
			if (cursor + 46 > endOffset || read32(view, cursor) !== 0x02014b50) {
				return fail("ZIP_CENTRAL", "Invalid central directory entry");
			}
			const flags = read16(view, cursor + 8);
			const method = read16(view, cursor + 10);
			const diskStart = read16(view, cursor + 34);
			const checksum = read32(view, cursor + 16);
			const compressedSize = read32(view, cursor + 20);
			const uncompressedSize = read32(view, cursor + 24);
			const nameLength = read16(view, cursor + 28);
			const extraLength = read16(view, cursor + 30);
			const entryCommentLength = read16(view, cursor + 32);
			const localOffset = read32(view, cursor + 42);
			const next = cursor + 46 + nameLength + extraLength + entryCommentLength;
			if (
				next > endOffset ||
				diskStart !== 0 ||
				(flags & 1) !== 0 ||
				(flags & 0x0008) !== 0 ||
				(flags & ~0x0800) !== 0 ||
				method !== 0 ||
				compressedSize !== uncompressedSize ||
				uncompressedSize > MAX_UNCOMPRESSED_BYTES
			) {
				return fail(
					"ZIP_FEATURE",
					"Encrypted, compressed, descriptor-based or oversized ZIP entries are not supported",
				);
			}
			const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
			if (!safeName(name) || entries.has(name)) {
				return fail("ZIP_PATH", "ZIP contains an unsafe or duplicate path");
			}
			totalSize += uncompressedSize;
			if (totalSize > MAX_UNCOMPRESSED_BYTES) {
				return fail("ZIP_BOMB", "ZIP exceeds the total uncompressed size limit");
			}
			entries.set(name, {
				name,
				method,
				flags,
				checksum,
				compressedSize,
				uncompressedSize,
				localOffset,
			});
			cursor = next;
		}
		if (cursor !== endOffset || entries.size !== entryCount) {
			return fail("ZIP_DIRECTORY", "ZIP central directory size mismatch");
		}
		const expected = new Set([MANIFEST_PATH, PACKAGE_PATH]);
		if (
			entries.size !== expected.size ||
			[...entries.keys()].some((name) => !expected.has(name))
		) {
			return fail("ZIP_CONTENTS", "ZIP must contain exactly manifest.json and library.json");
		}
		const readEntry = (entry: CentralEntry): Uint8Array => {
			const offset = entry.localOffset;
			if (offset + 30 > centralOffset || read32(view, offset) !== 0x04034b50) {
				throw new Error("Invalid local ZIP header");
			}
			const flags = read16(view, offset + 6);
			const method = read16(view, offset + 8);
			const nameLength = read16(view, offset + 26);
			const extraLength = read16(view, offset + 28);
			const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLength));
			const start = offset + 30 + nameLength + extraLength;
			const finish = start + entry.compressedSize;
			if (
				flags !== entry.flags ||
				method !== entry.method ||
				name !== entry.name ||
				read32(view, offset + 14) !== entry.checksum ||
				read32(view, offset + 18) !== entry.compressedSize ||
				read32(view, offset + 22) !== entry.uncompressedSize ||
				finish > centralOffset
			) {
				throw new Error("Local ZIP header does not match central directory");
			}
			const data = bytes.slice(start, finish);
			if (crc32(data) !== entry.checksum || data.length !== entry.uncompressedSize) {
				throw new Error("ZIP CRC or size validation failed");
			}
			return data;
		};
		const manifestBytes = readEntry(entries.get(MANIFEST_PATH)!);
		const payloadBytes = readEntry(entries.get(PACKAGE_PATH)!);
		const manifest = JSON.parse(decoder.decode(manifestBytes)) as Record<string, unknown>;
		if (
			manifest.format !== "2esds-zip" ||
			manifest.version !== 1 ||
			manifest.payload !== PACKAGE_PATH ||
			manifest.byteSize !== payloadBytes.length ||
			typeof manifest.sha256 !== "string" ||
			manifest.sha256 !== (await sha256(payloadBytes))
		) {
			return fail("ZIP_INTEGRITY", "ZIP manifest or SHA-256 payload integrity check failed");
		}
		const parsed = parseLibraryPackage(JSON.parse(decoder.decode(payloadBytes)));
		if (!parsed.ok) return fail(parsed.code, parsed.message);
		return { ok: true, value: parsed.value };
	} catch (error) {
		return fail("ZIP_INVALID", error instanceof Error ? error.message : "Invalid ZIP archive");
	}
}
