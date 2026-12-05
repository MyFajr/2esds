import type {
	ImportConflictResolutions,
	LibraryRepository,
	LibrarySnapshot,
} from "./library-repository";
import type { LibraryRecord, RecordKind } from "./types";
import { parseLibraryPackage } from "./package-format";
import { migrateSnapshot } from "./migrations";

export interface ImportConflict {
	readonly key: string;
	readonly kind: RecordKind;
	readonly id: string;
	readonly incomingName: string;
	readonly existingName: string;
}

export type PreparedPackageResult =
	| { readonly ok: true; readonly snapshot: LibrarySnapshot }
	| { readonly ok: false; readonly code: string; readonly message: string };

export type PackagePreviewResult =
	| {
			readonly ok: true;
			readonly snapshot: LibrarySnapshot;
			readonly conflicts: readonly ImportConflict[];
	  }
	| { readonly ok: false; readonly code: string; readonly message: string };

export function prepareLibraryPackage(raw: unknown): PreparedPackageResult {
	const parsed = parseLibraryPackage(raw);
	if (!parsed.ok) return { ok: false, code: parsed.code, message: parsed.message };
	const migrated = migrateSnapshot({
		schemaVersion: parsed.value.manifest.schemaVersion,
		records: parsed.value.records,
		recents: parsed.value.recents,
	});
	if (!migrated.ok) {
		return { ok: false, code: migrated.code, message: migrated.message };
	}
	return { ok: true, snapshot: migrated.value };
}

export function previewLibraryPackage(
	library: LibraryRepository,
	raw: unknown,
): PackagePreviewResult {
	const prepared = prepareLibraryPackage(raw);
	if (!prepared.ok) return prepared;
	const conflicts = prepared.snapshot.records.flatMap((record) => {
		const existing = library.get(record.kind, record.id);
		if (!existing) return [];
		return [
			{
				key: `${record.kind}:${record.id}`,
				kind: record.kind,
				id: record.id,
				incomingName: record.name,
				existingName: existing.name,
			},
		];
	});
	return { ok: true, snapshot: prepared.snapshot, conflicts };
}

export function importPreparedLibraryPackage(
	library: LibraryRepository,
	snapshot: LibrarySnapshot,
	mode: "merge" | "replace",
	resolutions: ImportConflictResolutions = {},
): { ok: boolean; code: string; message: string; imported?: number; skipped?: number } {
	const result = library.importSnapshot(snapshot, mode, resolutions);
	return {
		ok: result.ok,
		code: result.code,
		message: result.message,
		...(result.value?.imported !== undefined ? { imported: result.value.imported } : {}),
		...(result.value?.skipped !== undefined ? { skipped: result.value.skipped } : {}),
	};
}

export function importLibraryPackage(
	library: LibraryRepository,
	raw: unknown,
	mode: "merge" | "replace",
	resolutions: ImportConflictResolutions = {},
): { ok: boolean; code: string; message: string; imported?: number; skipped?: number } {
	const prepared = prepareLibraryPackage(raw);
	if (!prepared.ok) {
		return { ok: false, code: prepared.code, message: prepared.message };
	}
	return importPreparedLibraryPackage(library, prepared.snapshot, mode, resolutions);
}

export function importRecordKey(record: Pick<LibraryRecord, "kind" | "id">): string {
	return `${record.kind}:${record.id}`;
}
