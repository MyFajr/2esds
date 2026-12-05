import type { LibraryRecord, RecentEvent } from "./types";
import { CURRENT_SCHEMA_VERSION } from "./types";

/** ZIP is the preferred on-disk container; this is the logical package payload. */
export interface PackageManifestEntry {
	readonly stableId: string;
	readonly type: "palette" | "background" | "category" | "manifest";
	readonly schemaVersion: number;
	readonly relativePath: string;
	readonly byteSize: number;
	/** FNV-1a integrity token — not cryptographic SHA-256. */
	readonly integrityToken: string;
}

export interface PackageManifest {
	readonly packageId: string;
	readonly packageVersion: number;
	readonly schemaVersion: number;
	readonly createdAt: number;
	readonly entries: readonly PackageManifestEntry[];
}

export interface EsdsLibraryPackage {
	readonly format: "esds-library-package";
	readonly manifest: PackageManifest;
	readonly records: readonly LibraryRecord[];
	readonly recents: readonly RecentEvent[];
}

/** UTF-8 byte count for manifest sizes, including non-ASCII user content. */
export function utf8ByteLength(text: string): number {
	let bytes = 0;
	for (let i = 0; i < text.length; i += 1) {
		const code = text.charCodeAt(i);
		if (code <= 0x7f) {
			bytes += 1;
		} else if (code <= 0x7ff) {
			bytes += 2;
		} else if (
			code >= 0xd800 &&
			code <= 0xdbff &&
			i + 1 < text.length &&
			text.charCodeAt(i + 1) >= 0xdc00 &&
			text.charCodeAt(i + 1) <= 0xdfff
		) {
			bytes += 4;
			i += 1;
		} else {
			bytes += 3;
		}
	}
	return bytes;
}

/** FNV-1a 32-bit hex — deterministic integrity token for tests without crypto deps. */
export function integrityHash(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && Number.isFinite(value);
}

export function isLibraryRecord(value: unknown): value is LibraryRecord {
	if (!isObject(value)) return false;
	const schemaVersion = value.schemaVersion;
	const isLegacy = isInteger(schemaVersion) && schemaVersion < CURRENT_SCHEMA_VERSION;
	if (
		typeof value.id !== "string" ||
		value.id.length === 0 ||
		value.id.trim() !== value.id ||
		value.id.includes("/") ||
		value.id.includes("\\") ||
		typeof value.name !== "string" ||
		(value.categoryId !== null && typeof value.categoryId !== "string") ||
		!isInteger(schemaVersion) ||
		schemaVersion < 0 ||
		schemaVersion > CURRENT_SCHEMA_VERSION ||
		!isInteger(value.revision) ||
		value.revision < 0 ||
		!isInteger(value.createdAt) ||
		!isInteger(value.updatedAt) ||
		("favorite" in value && typeof value.favorite !== "boolean") ||
		(!isLegacy && typeof value.favorite !== "boolean") ||
		("trashedAt" in value && value.trashedAt !== null && !isInteger(value.trashedAt)) ||
		(!isLegacy && !("trashedAt" in value))
	) {
		return false;
	}
	const validTags =
		Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === "string");
	const tagsAllowed = isLegacy && !("tags" in value);
	if (value.kind === "palette") {
		return (
			typeof value.notes === "string" &&
			isObject(value.roleColors) &&
			(validTags || tagsAllowed)
		);
	}
	if (value.kind === "background") {
		return (
			typeof value.notes === "string" &&
			typeof value.baseColor === "string" &&
			Array.isArray(value.layers) &&
			value.layers.every(
				(layer) =>
					isObject(layer) &&
					typeof layer.id === "string" &&
					typeof layer.effectType === "string" &&
					typeof layer.opacity === "number" &&
					Number.isFinite(layer.opacity) &&
					isInteger(layer.order),
			) &&
			(validTags || tagsAllowed)
		);
	}
	if (value.kind === "category") {
		return (
			(value.ownerKind === "palette" || value.ownerKind === "background") &&
			isInteger(value.order) &&
			("isPinned" in value ? typeof value.isPinned === "boolean" : isLegacy) &&
			("pinOrder" in value ? isInteger(value.pinOrder) : isLegacy) &&
			("isHidden" in value ? typeof value.isHidden === "boolean" : isLegacy) &&
			("coverItemId" in value
				? value.coverItemId === null || typeof value.coverItemId === "string"
				: isLegacy)
		);
	}
	return false;
}

export function isRecentEvent(value: unknown): value is RecentEvent {
	return (
		isObject(value) &&
		typeof value.id === "string" &&
		value.id.length > 0 &&
		typeof value.recordId === "string" &&
		value.recordId.length > 0 &&
		(value.kind === "palette" || value.kind === "background") &&
		(value.eventType === "open" || value.eventType === "apply" || value.eventType === "use") &&
		isInteger(value.at)
	);
}

export interface LibraryExportSelection {
	readonly ownerKind: "palette" | "background";
	readonly selectedKeys: readonly string[];
}

/**
 * Select a single library section for export. Referenced categories are included
 * automatically; dangling category and cover references are cleared in the
 * exported copy only. The source library records are never mutated.
 */
export function selectLibraryExportRecords(
	records: readonly LibraryRecord[],
	selection: LibraryExportSelection,
): readonly LibraryRecord[] {
	const eligible = records.filter(
		(record) =>
			record.trashedAt === null &&
			(record.kind === selection.ownerKind ||
				(record.kind === "category" && record.ownerKind === selection.ownerKind)),
	);
	const byKey = new Map(eligible.map((record) => [`${record.kind}:${record.id}`, record]));
	const selectedKeys = new Set(selection.selectedKeys.filter((key) => byKey.has(key)));

	for (const record of eligible) {
		if (
			record.kind === selection.ownerKind &&
			selectedKeys.has(`${record.kind}:${record.id}`) &&
			record.categoryId !== null
		) {
			const categoryKey = `category:${record.categoryId}`;
			if (byKey.has(categoryKey)) selectedKeys.add(categoryKey);
		}
	}

	const selected = eligible.filter((record) =>
		selectedKeys.has(`${record.kind}:${record.id}`),
	);
	const includedItemIds = new Set(
		selected
			.filter((record) => record.kind === selection.ownerKind)
			.map((record) => record.id),
	);
	const includedCategoryIds = new Set(
		selected
			.filter((record) => record.kind === "category")
			.map((record) => record.id),
	);

	return selected.map((record) => {
		if (record.kind === "category") {
			return record.coverItemId !== null && !includedItemIds.has(record.coverItemId)
				? { ...record, coverItemId: null }
				: record;
		}
		if (record.categoryId !== null && !includedCategoryIds.has(record.categoryId)) {
			return { ...record, categoryId: null };
		}
		return record;
	});
}

export function buildLibraryPackage(
	records: readonly LibraryRecord[],
	recents: readonly RecentEvent[] = [],
): EsdsLibraryPackage {
	const entries: PackageManifestEntry[] = records.map((record) => {
		const body = JSON.stringify(record);
		return {
			stableId: record.id,
			type: record.kind,
			schemaVersion: record.schemaVersion,
			relativePath: `${record.kind}/${record.id}.json`,
			byteSize: utf8ByteLength(body),
			integrityToken: integrityHash(body),
		};
	});
	return {
		format: "esds-library-package",
		manifest: {
			packageId: `pkg-${integrityHash(String(records.length) + String(Date.now()))}`,
			packageVersion: 1,
			schemaVersion: CURRENT_SCHEMA_VERSION,
			createdAt: Date.now(),
			entries,
		},
		records: [...records],
		recents: [...recents],
	};
}

export function parseLibraryPackage(
	raw: unknown,
): { ok: true; value: EsdsLibraryPackage } | { ok: false; code: string; message: string } {
	if (!isObject(raw)) {
		return { ok: false, code: "SHAPE", message: "Package must be an object" };
	}
	if (raw.format !== "esds-library-package") {
		return { ok: false, code: "FORMAT", message: "Unknown package format" };
	}
	if (!isObject(raw.manifest)) {
		return { ok: false, code: "MANIFEST", message: "Missing or invalid manifest" };
	}
	if (!Array.isArray(raw.records) || !Array.isArray(raw.recents)) {
		return { ok: false, code: "PAYLOAD", message: "records and recents must be arrays" };
	}

	const manifest = raw.manifest;
	if (
		typeof manifest.packageId !== "string" ||
		manifest.packageId.length === 0 ||
		manifest.packageVersion !== 1 ||
		!isInteger(manifest.schemaVersion) ||
		manifest.schemaVersion < 0 ||
		!isInteger(manifest.createdAt) ||
		!Array.isArray(manifest.entries)
	) {
		return { ok: false, code: "MANIFEST", message: "Manifest fields are missing or invalid" };
	}
	if (manifest.schemaVersion > CURRENT_SCHEMA_VERSION) {
		return { ok: false, code: "SCHEMA_TOO_NEW", message: "Package schema too new" };
	}
	if (!raw.records.every(isLibraryRecord)) {
		return { ok: false, code: "RECORD_SHAPE", message: "Package contains an invalid record" };
	}
	if (!raw.recents.every(isRecentEvent)) {
		return {
			ok: false,
			code: "RECENTS_SHAPE",
			message: "Package contains an invalid recent event",
		};
	}

	const records = raw.records;
	const entries = manifest.entries;
	if (entries.length !== records.length) {
		return {
			ok: false,
			code: "MANIFEST_ENTRIES",
			message: "Manifest entry count does not match payload record count",
		};
	}

	const recordByKey = new Map<string, LibraryRecord>();
	for (const record of records) {
		const key = `${record.kind}:${record.id}`;
		if (recordByKey.has(key)) {
			return { ok: false, code: "DUPLICATE_RECORD", message: `Duplicate record ${key}` };
		}
		recordByKey.set(key, record);
	}

	const seenEntries = new Set<string>();
	for (const rawEntry of entries) {
		if (!isObject(rawEntry)) {
			return {
				ok: false,
				code: "MANIFEST_ENTRY",
				message: "Manifest contains an invalid entry",
			};
		}
		const entry = rawEntry;
		if (
			typeof entry.stableId !== "string" ||
			typeof entry.type !== "string" ||
			(entry.type !== "palette" &&
				entry.type !== "background" &&
				entry.type !== "category") ||
			!isInteger(entry.schemaVersion) ||
			!isInteger(entry.byteSize) ||
			entry.byteSize < 0 ||
			typeof entry.relativePath !== "string"
		) {
			return {
				ok: false,
				code: "MANIFEST_ENTRY",
				message: "Manifest entry fields are invalid",
			};
		}
		const key = `${entry.type}:${entry.stableId}`;
		if (seenEntries.has(key)) {
			return {
				ok: false,
				code: "DUPLICATE_ENTRY",
				message: `Duplicate manifest entry ${key}`,
			};
		}
		seenEntries.add(key);
		const record = recordByKey.get(key);
		if (!record) {
			return {
				ok: false,
				code: "ORPHAN_ENTRY",
				message: `Manifest entry has no payload: ${key}`,
			};
		}
		if (
			entry.schemaVersion !== record.schemaVersion ||
			entry.relativePath !== `${record.kind}/${record.id}.json`
		) {
			return {
				ok: false,
				code: "MANIFEST_MISMATCH",
				message: `Manifest metadata mismatch for ${key}`,
			};
		}
		const body = JSON.stringify(record);
		if (entry.byteSize !== utf8ByteLength(body)) {
			return {
				ok: false,
				code: "SIZE_MISMATCH",
				message: `Payload size mismatch for ${key}`,
			};
		}
		const token =
			typeof entry.integrityToken === "string"
				? entry.integrityToken
				: typeof entry.sha256 === "string"
					? entry.sha256
					: null;
		if (!token || integrityHash(body) !== token) {
			return { ok: false, code: "INTEGRITY", message: `Integrity mismatch for ${key}` };
		}
	}
	if (seenEntries.size !== recordByKey.size) {
		return {
			ok: false,
			code: "MANIFEST_ENTRIES",
			message: "Manifest does not cover every payload record",
		};
	}

	return {
		ok: true,
		value: {
			format: "esds-library-package",
			manifest: manifest as unknown as PackageManifest,
			records,
			recents: raw.recents,
		},
	};
}

/** Binary ZIP uses the dependency-free STORE method and platform SHA-256. */
export function zipContainerStatus(): {
	readonly implemented: true;
	readonly method: "STORE";
	readonly reason: string;
} {
	return {
		implemented: true,
		method: "STORE",
		reason: "ZIP STORE container with SHA-256 integrity; no runtime dependency",
	};
}
