import type {
	ImportConflictAction,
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

export interface ImportObjectFailure {
	readonly kind: RecordKind | "recents";
	readonly id: string;
	readonly name: string;
	readonly code: string;
	readonly message: string;
}

export interface BestEffortImportResult {
	readonly ok: true;
	readonly imported: number;
	readonly skipped: number;
	readonly failed: readonly ImportObjectFailure[];
	readonly idMap: Readonly<Record<string, string>>;
}

export function importPreparedLibraryPackageBestEffort(
	library: LibraryRepository,
	snapshot: LibrarySnapshot,
	resolutions: ImportConflictResolutions = {},
	selectedKeys?: readonly string[],
): BestEffortImportResult {
	const selected = selectedKeys ? new Set(selectedKeys) : null;
	const isSelected = (key: string) => selected === null || selected.has(key);
	const categories = new Map(
		snapshot.records
			.filter((record) => record.kind === "category")
			.map((record) => [record.id, record]),
	);
	const importedIds: Record<string, string> = {};
	const processedCategories = new Set<string>();
	const failed: ImportObjectFailure[] = [];
	let imported = 0;
	let skipped = 0;

	const mergeIdMap = (map: Readonly<Record<string, string>>) => {
		Object.assign(importedIds, map);
	};

	const items = snapshot.records.filter(
		(record) => record.kind === "palette" || record.kind === "background",
	);
	for (const item of items) {
		const itemKey = importRecordKey(item);
		if (!isSelected(itemKey)) continue;
		const existingItem = library.get(item.kind, item.id);
		const itemAction = resolutions[itemKey] ?? "skip";
		if (existingItem && itemAction === "skip") {
			skipped += 1;
			continue;
		}

		const group: LibraryRecord[] = [];
		const groupResolutions: Record<string, ImportConflictAction> = {};
		let targetCategoryId = item.categoryId;
		let sourceCategory: Extract<LibraryRecord, { kind: "category" }> | undefined;
		let targetCategory: Extract<LibraryRecord, { kind: "category" }> | undefined;

		if (item.categoryId !== null) {
			sourceCategory = categories.get(item.categoryId);
			const sourceCategoryKey = sourceCategory
				? importRecordKey(sourceCategory)
				: `category:${item.categoryId}`;
			targetCategoryId = importedIds[sourceCategoryKey] ?? item.categoryId;
			const foundTarget = library.get("category", targetCategoryId);
			if (foundTarget?.kind === "category") targetCategory = foundTarget;

			if (sourceCategory) {
				const categoryAction = resolutions[sourceCategoryKey] ?? "skip";
				const mappedCategory = targetCategoryId !== sourceCategory.id;
				const duplicateRequested = categoryAction === "duplicate" && !mappedCategory;
				const replaceRequested = categoryAction === "replace" || mappedCategory;
				const includeCategory = !targetCategory || duplicateRequested || replaceRequested;
				if (includeCategory) {
					const coverItemId =
						sourceCategory.coverItemId === item.id
							? item.id
							: duplicateRequested
								? null
								: (targetCategory?.coverItemId ?? null);
					const categoryRecord = {
						...sourceCategory,
						id: mappedCategory ? targetCategoryId : sourceCategory.id,
						coverItemId,
					};
					group.push(categoryRecord);
					if (duplicateRequested) {
						groupResolutions[sourceCategoryKey] = "duplicate";
					} else if (targetCategory) {
						groupResolutions[importRecordKey(categoryRecord)] = "replace";
					}
					processedCategories.add(sourceCategory.id);
				} else if (
					targetCategory &&
					sourceCategory.coverItemId === item.id &&
					resolutions[sourceCategoryKey] !== "skip" &&
					itemAction !== "duplicate"
				) {
					group.push({ ...targetCategory, coverItemId: item.id });
					groupResolutions[importRecordKey(targetCategory)] = "replace";
					processedCategories.add(sourceCategory.id);
				} else if (isSelected(sourceCategoryKey) && targetCategory) {
					skipped += 1;
					processedCategories.add(sourceCategory.id);
				}
			}
		}

		const itemRecord: LibraryRecord =
			item.categoryId === null ? item : { ...item, categoryId: targetCategoryId };
		group.push(itemRecord);
		if (existingItem) groupResolutions[itemKey] = itemAction;
		const result = library.importSnapshot(
			{
				schemaVersion: snapshot.schemaVersion,
				records: group,
				recents: [],
			},
			"merge",
			groupResolutions,
		);
		if (!result.ok || !result.value) {
			if (sourceCategory) processedCategories.add(sourceCategory.id);
			failed.push({
				kind: item.kind,
				id: item.id,
				name: item.name,
				code: result.ok ? "IMPORT_RESULT_MISSING" : result.code,
				message: result.ok
					? "Repository import returned no result payload"
					: result.message,
			});
			continue;
		}
		imported += result.value.imported;
		skipped += result.value.skipped;
		mergeIdMap(result.value.idMap);
	}

	for (const category of categories.values()) {
		const categoryKey = importRecordKey(category);
		if (!isSelected(categoryKey) || processedCategories.has(category.id)) continue;
		const targetId = importedIds[categoryKey] ?? category.id;
		const existing = library.get("category", targetId);
		const action = resolutions[categoryKey] ?? "skip";
		if (existing && action === "skip" && targetId === category.id) {
			skipped += 1;
			continue;
		}
		const cover =
			category.coverItemId === null
				? null
				: library.get(category.ownerKind, category.coverItemId);
		const coverItemId =
			cover &&
			(cover.kind === "palette" || cover.kind === "background") &&
			cover.categoryId === targetId &&
			cover.trashedAt === null
				? cover.id
				: null;
		const categoryRecord = { ...category, id: targetId, coverItemId };
		const categoryResolutions: Record<string, ImportConflictAction> = {};
		if (existing && targetId === category.id) {
			categoryResolutions[categoryKey] = action;
		} else if (existing) {
			categoryResolutions[importRecordKey(categoryRecord)] = "replace";
		}
		const result = library.importSnapshot(
			{
				schemaVersion: snapshot.schemaVersion,
				records: [categoryRecord],
				recents: [],
			},
			"merge",
			categoryResolutions,
		);
		if (!result.ok || !result.value) {
			failed.push({
				kind: "category",
				id: category.id,
				name: category.name,
				code: result.ok ? "IMPORT_RESULT_MISSING" : result.code,
				message: result.ok
					? "Repository import returned no result payload"
					: result.message,
			});
			continue;
		}
		imported += result.value.imported;
		skipped += result.value.skipped;
		mergeIdMap(result.value.idMap);
		processedCategories.add(category.id);
	}

	if (selected === null || selected.size > 0) {
		const recents = snapshot.recents.map((event) => ({
			...event,
			recordId: importedIds[`${event.kind}:${event.recordId}`] ?? event.recordId,
		}));
		const result = library.importSnapshot(
			{
				schemaVersion: snapshot.schemaVersion,
				records: [],
				recents,
			},
			"merge",
		);
		if (!result.ok) {
			failed.push({
				kind: "recents",
				id: "recents",
				name: "Recent activity",
				code: result.code,
				message: result.message,
			});
		}
	}

	return {
		ok: true,
		imported,
		skipped,
		failed,
		idMap: importedIds,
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
