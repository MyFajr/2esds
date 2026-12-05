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

/** FNV-1a 32-bit hex — deterministic integrity token for tests without crypto deps. */
export function integrityHash(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i += 1) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, "0");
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
			byteSize: body.length,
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
	if (!raw || typeof raw !== "object") {
		return { ok: false, code: "SHAPE", message: "Package must be an object" };
	}
	const root = raw as Record<string, unknown>;
	if (root.format !== "esds-library-package") {
		return { ok: false, code: "FORMAT", message: "Unknown package format" };
	}
	if (!root.manifest || typeof root.manifest !== "object") {
		return { ok: false, code: "MANIFEST", message: "Missing manifest" };
	}
	if (!Array.isArray(root.records)) {
		return { ok: false, code: "RECORDS", message: "Missing records array" };
	}
	const manifest = root.manifest as PackageManifest;
	if (manifest.schemaVersion > CURRENT_SCHEMA_VERSION) {
		return { ok: false, code: "SCHEMA_TOO_NEW", message: "Package schema too new" };
	}
	// Verify entry hashes when present
	for (const entry of manifest.entries ?? []) {
		const record = (root.records as LibraryRecord[]).find((item) => item.id === entry.stableId);
		if (!record) continue;
		const body = JSON.stringify(record);
		const token =
			"integrityToken" in entry &&
			typeof (entry as { integrityToken?: string }).integrityToken === "string"
				? (entry as { integrityToken: string }).integrityToken
				: (entry as { sha256?: string }).sha256;
		if (token !== undefined && integrityHash(body) !== token) {
			return {
				ok: false,
				code: "INTEGRITY",
				message: `Integrity mismatch for ${entry.stableId}`,
			};
		}
	}
	return {
		ok: true,
		value: {
			format: "esds-library-package",
			manifest,
			records: root.records as LibraryRecord[],
			recents: Array.isArray(root.recents) ? (root.recents as RecentEvent[]) : [],
		},
	};
}

/**
 * Binary ZIP encoding is not implemented without an approved compression dependency.
 * Callers must use the logical package JSON (or a future ZipPackageAdapter).
 */
export function zipContainerStatus(): {
	readonly implemented: false;
	readonly reason: string;
} {
	return {
		implemented: false,
		reason: "Binary ZIP adapter deferred — no approved zip dependency; logical package format is active",
	};
}
