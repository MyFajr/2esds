import type { LibraryRepository } from "./library-repository";
import { parseLibraryPackage } from "./package-format";
import { migrateSnapshot } from "./migrations";

export function importLibraryPackage(
	library: LibraryRepository,
	raw: unknown,
	mode: "merge" | "replace",
): { ok: boolean; code: string; message: string; imported?: number; skipped?: number } {
	const parsed = parseLibraryPackage(raw);
	if (!parsed.ok) return { ok: false, code: parsed.code, message: parsed.message };
	const migrated = migrateSnapshot({
		schemaVersion: parsed.value.manifest.schemaVersion,
		records: parsed.value.records,
		recents: parsed.value.recents,
	});
	if (!migrated.ok) return { ok: false, code: migrated.code, message: migrated.message };
	const result = library.importSnapshot(migrated.value, mode);
	return {
		ok: result.ok,
		code: result.code,
		message: result.message,
		...(result.value?.imported !== undefined ? { imported: result.value.imported } : {}),
		...(result.value?.skipped !== undefined ? { skipped: result.value.skipped } : {}),
	};
}
