import type {
	ImportConflictAction,
	ImportConflictResolutions,
	LibraryRepository,
	LibrarySnapshot,
} from "./library-repository";
import type { LibraryRecord, RecordKind } from "./types";
import { integrityHash, parseLibraryPackage } from "./package-format";
import { migrateSnapshot } from "./migrations";

export type ImportConflictClassification =
	| "same-id-same-content"
	| "same-id-changed-content"
	| "different-id-same-content"
	| "same-name-different-id";

export interface ImportConflict {
	readonly key: string;
	readonly kind: RecordKind;
	readonly id: string;
	readonly existingId: string;
	readonly incomingName: string;
	readonly existingName: string;
	readonly classification: ImportConflictClassification;
	readonly changedFields: readonly string[];
	readonly fieldDiffs: readonly {
		field: string;
		existingValue: string;
		incomingValue: string;
	}[];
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
	const manifest = parsed.value.manifest;
	const entries = new Map(
		manifest.entries.map((entry) => [`${entry.type}:${entry.stableId}`, entry]),
	);
	const operationId = `import-${manifest.packageId}-${Date.now()}`;
	const sourceSnapshot: LibrarySnapshot = {
		schemaVersion: manifest.schemaVersion,
		records: parsed.value.records.map((record) => {
			const entry = entries.get(`${record.kind}:${record.id}`);
			return {
				...record,
				importProvenance: {
					operationId,
					packageId: manifest.packageId,
					packageVersion: manifest.packageVersion,
					sourceKind: record.kind,
					sourceId: record.id,
					sourcePath: entry?.relativePath ?? `${record.kind}/${record.id}.json`,
					sourceSchemaVersion: entry?.schemaVersion ?? record.schemaVersion,
					sourceSha256: integrityHash(JSON.stringify(record)),
					importedAt: Date.now(),
					result: "created" as const,
				},
			};
		}),
		recents: parsed.value.recents,
		...(parsed.value.preferences ? { preferences: parsed.value.preferences } : {}),
		...(parsed.value.trashRecords ? { trashRecords: parsed.value.trashRecords } : {}),
		...(parsed.value.activityEvents ? { activityEvents: parsed.value.activityEvents } : {}),
	};
	const migrated = migrateSnapshot(sourceSnapshot);
	if (!migrated.ok) {
		return { ok: false, code: migrated.code, message: migrated.message };
	}
	return { ok: true, snapshot: migrated.value };
}

function comparableRecord(record: LibraryRecord): Record<string, unknown> {
	const {
		id: _id,
		revision: _revision,
		createdAt: _createdAt,
		updatedAt: _updatedAt,
		importProvenance: _importProvenance,
		...content
	} = record;
	return content;
}

function stableValue(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(stableValue).join(",")}]`;
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
			a < b ? -1 : a > b ? 1 : 0,
		);
		return `{${entries
			.map(([key, item]) => `${JSON.stringify(key)}:${stableValue(item)}`)
			.join(",")}}`;
	}
	return JSON.stringify(value) ?? "undefined";
}

function recordFieldDiffs(
	incoming: LibraryRecord,
	existing: LibraryRecord,
): readonly { field: string; existingValue: string; incomingValue: string }[] {
	const left = comparableRecord(incoming);
	const right = comparableRecord(existing);
	return [...new Set([...Object.keys(left), ...Object.keys(right)])]
		.filter((key) => stableValue(left[key]) !== stableValue(right[key]))
		.sort()
		.map((field) => {
			const summarize = (value: unknown) => {
				const serialized = stableValue(value);
				return serialized.length > 120 ? `${serialized.slice(0, 117)}...` : serialized;
			};
			return {
				field,
				existingValue: summarize(right[field]),
				incomingValue: summarize(left[field]),
			};
		});
}

export function previewLibraryPackage(
	library: LibraryRepository,
	raw: unknown,
): PackagePreviewResult {
	const prepared = prepareLibraryPackage(raw);
	if (!prepared.ok) return prepared;
	const conflicts: ImportConflict[] = [];
	for (const record of prepared.snapshot.records) {
		const key = importRecordKey(record);
		const sameId = library.get(record.kind, record.id);
		if (sameId) {
			const fieldDiffs = recordFieldDiffs(record, sameId);
			const changedFields = fieldDiffs.map((diff) => diff.field);
			conflicts.push({
				key,
				kind: record.kind,
				id: record.id,
				existingId: sameId.id,
				incomingName: record.name,
				existingName: sameId.name,
				classification:
					changedFields.length === 0 ? "same-id-same-content" : "same-id-changed-content",
				changedFields,
				fieldDiffs,
			});
			continue;
		}
		const sameContent = library
			.list(record.kind, { includeTrashed: true })
			.find(
				(candidate) =>
					stableValue(comparableRecord(candidate)) ===
					stableValue(comparableRecord(record)),
			);
		if (sameContent) {
			conflicts.push({
				key,
				kind: record.kind,
				id: record.id,
				existingId: sameContent.id,
				incomingName: record.name,
				existingName: sameContent.name,
				classification: "different-id-same-content",
				changedFields: [],
				fieldDiffs: [],
			});
			continue;
		}
		const sameName = library
			.list(record.kind, { includeTrashed: true })
			.find(
				(candidate) =>
					candidate.name.trim().toLowerCase() === record.name.trim().toLowerCase() &&
					(record.kind !== "category" ||
						(candidate.kind === "category" &&
							candidate.ownerKind === record.ownerKind)),
			);
		if (sameName) {
			const fieldDiffs = recordFieldDiffs(record, sameName);
			conflicts.push({
				key,
				kind: record.kind,
				id: record.id,
				existingId: sameName.id,
				incomingName: record.name,
				existingName: sameName.name,
				classification: "same-name-different-id",
				changedFields: fieldDiffs.map((diff) => diff.field),
				fieldDiffs,
			});
		}
	}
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

export interface ImportProgress {
	readonly total: number;
	readonly completed: number;
	readonly failed: number;
	readonly skipped: number;
	readonly lastRecordKey: string;
}

export interface ImportPersistenceResult {
	readonly ok: boolean;
	readonly code: string;
	readonly message: string;
}

export interface BestEffortImportOptions {
	readonly selectedKeys?: readonly string[];
	readonly categoryDestinations?: Readonly<Record<string, string | null>>;
	readonly onCommit?: (progress: ImportProgress) => Promise<ImportPersistenceResult>;
	readonly onFailure?: (progress: ImportProgress) => Promise<ImportPersistenceResult>;
	readonly onRollback?: (progress: ImportProgress) => Promise<ImportPersistenceResult>;
}

export interface BestEffortImportResult {
	readonly ok: true;
	readonly imported: number;
	readonly skipped: number;
	readonly failed: readonly ImportObjectFailure[];
	readonly idMap: Readonly<Record<string, string>>;
	readonly persisted: boolean;
	readonly storageFailure: string | null;
}

export async function importPreparedLibraryPackageBestEffort(
	library: LibraryRepository,
	snapshot: LibrarySnapshot,
	resolutions: ImportConflictResolutions = {},
	options: BestEffortImportOptions = {},
): Promise<BestEffortImportResult> {
	const selected = options.selectedKeys ? new Set(options.selectedKeys) : null;
	const isSelected = (key: string) => selected === null || selected.has(key);
	const categories = new Map(
		snapshot.records
			.filter((record) => record.kind === "category")
			.map((record) => [record.id, record]),
	);
	const importedIds: Record<string, string> = {};
	const processedCategories = new Set<string>();
	const failed: ImportObjectFailure[] = [];
	const items = snapshot.records.filter(
		(record) => record.kind === "palette" || record.kind === "background",
	);
	const selectedItems = items.filter((record) => isSelected(importRecordKey(record)));
	const neededCategoryIds = new Set(
		selectedItems
			.filter(
				(record) =>
					record.categoryId !== null &&
					(options.categoryDestinations?.[importRecordKey(record)] ?? "package") ===
						"package",
			)
			.map((record) => record.categoryId as string),
	);
	const standaloneCategories = [...categories.values()].filter(
		(record) => isSelected(importRecordKey(record)) && !neededCategoryIds.has(record.id),
	);
	const total =
		selectedItems.length +
		standaloneCategories.length +
		(selectedItems.length > 0 && snapshot.recents.length > 0 ? 1 : 0);
	let imported = 0;
	let skipped = 0;
	let completed = 0;
	let failedCount = 0;
	let persisted = false;
	let storageFailure: string | null = null;
	let stop = false;

	const mergeIdMap = (map: Readonly<Record<string, string>>) => {
		Object.assign(importedIds, map);
	};
	const progress = (lastRecordKey: string): ImportProgress => ({
		total,
		completed,
		failed: failedCount,
		skipped,
		lastRecordKey,
	});
	const notify = async (
		hook: BestEffortImportOptions["onCommit"],
		value: ImportProgress,
	): Promise<boolean> => {
		if (!hook) return true;
		const result = await hook(value);
		if (!result.ok) {
			storageFailure = `${result.code}: ${result.message}`;
			return false;
		}
		if (result.code !== "NO_HOST" && result.code !== "NO_SESSION") persisted = true;
		return true;
	};
	const rollbackCurrent = async (
		before: LibrarySnapshot,
		lastRecordKey: string,
	): Promise<void> => {
		const restored = library.importSnapshot(before, "replace");
		if (!restored.ok) {
			storageFailure = `In-memory rollback failed: ${restored.message}`;
		}
		const saved = await notify(options.onRollback, progress(lastRecordKey));
		if (!saved && storageFailure === null) storageFailure = "Rollback persistence failed";
	};

	for (const item of selectedItems) {
		const itemKey = importRecordKey(item);
		const existingItem = library.get(item.kind, item.id);
		const itemAction = resolutions[itemKey] ?? "skip";
		const hasExplicitItemResolution = Object.prototype.hasOwnProperty.call(
			resolutions,
			itemKey,
		);
		if (itemAction === "skip" && (existingItem !== null || hasExplicitItemResolution)) {
			skipped += 1;
			if (!(await notify(options.onFailure, progress(itemKey)))) {
				stop = true;
				break;
			}
			continue;
		}

		const group: LibraryRecord[] = [];
		const groupResolutions: Record<string, ImportConflictAction> = {};
		let targetCategoryId = item.categoryId;
		let sourceCategory: Extract<LibraryRecord, { kind: "category" }> | undefined;
		let targetCategory: Extract<LibraryRecord, { kind: "category" }> | undefined;
		const configuredDestination = options.categoryDestinations?.[itemKey];
		const destination = configuredDestination === undefined ? "package" : configuredDestination;

		if (destination === null) {
			targetCategoryId = null;
		} else if (destination !== "package") {
			const destinationCategory = library.get("category", destination);
			if (
				destinationCategory?.kind !== "category" ||
				destinationCategory.ownerKind !== item.kind
			) {
				failedCount += 1;
				failed.push({
					kind: item.kind,
					id: item.id,
					name: item.name,
					code: "CATEGORY_DESTINATION",
					message:
						"Selected destination category is missing or belongs to another record type",
				});
				if (!(await notify(options.onFailure, progress(itemKey)))) {
					stop = true;
					break;
				}
				continue;
			}
			targetCategoryId = destination;
		} else if (item.categoryId !== null) {
			sourceCategory = categories.get(item.categoryId);
			const sourceCategoryKey = sourceCategory
				? importRecordKey(sourceCategory)
				: `category:${item.categoryId}`;
			targetCategoryId = importedIds[sourceCategoryKey] ?? item.categoryId;
			const foundTarget = library.get("category", targetCategoryId);
			if (foundTarget?.kind === "category") targetCategory = foundTarget;

			if (!sourceCategory && !targetCategory) {
				failedCount += 1;
				failed.push({
					kind: item.kind,
					id: item.id,
					name: item.name,
					code: "CATEGORY_MISSING",
					message: "Package item references a category that is not available",
				});
				if (!(await notify(options.onFailure, progress(itemKey)))) {
					stop = true;
					break;
				}
				continue;
			}

			if (sourceCategory) {
				const categoryAction = resolutions[sourceCategoryKey] ?? "skip";
				const hasExplicitCategoryResolution = Object.prototype.hasOwnProperty.call(
					resolutions,
					sourceCategoryKey,
				);
				if (categoryAction === "skip" && hasExplicitCategoryResolution && !targetCategory) {
					const skippedSourceCategory = sourceCategory;
					const matchingCategory = library
						.list("category")
						.find(
							(record): record is Extract<LibraryRecord, { kind: "category" }> =>
								record.kind === "category" &&
								record.ownerKind === item.kind &&
								record.name.trim().toLowerCase() ===
									skippedSourceCategory.name.trim().toLowerCase(),
						);
					if (!matchingCategory) {
						failedCount += 1;
						failed.push({
							kind: item.kind,
							id: item.id,
							name: item.name,
							code: "CATEGORY_CONFLICT_SKIPPED",
							message:
								"The package category was skipped and no existing same-name category can receive this item",
						});
						if (!(await notify(options.onFailure, progress(itemKey)))) {
							stop = true;
							break;
						}
						continue;
					}
					targetCategory = matchingCategory;
					targetCategoryId = matchingCategory.id;
					importedIds[sourceCategoryKey] = matchingCategory.id;
				}
				const mappedCategory = targetCategoryId !== sourceCategory.id;
				const keepMappedCategory =
					categoryAction === "skip" &&
					hasExplicitCategoryResolution &&
					targetCategory !== undefined;
				const duplicateRequested = categoryAction === "duplicate" && !mappedCategory;
				const replaceRequested =
					!keepMappedCategory && (categoryAction === "replace" || mappedCategory);
				const includeCategory =
					!keepMappedCategory &&
					(!targetCategory || duplicateRequested || replaceRequested);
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
			} else if (targetCategory?.ownerKind !== item.kind) {
				failedCount += 1;
				failed.push({
					kind: item.kind,
					id: item.id,
					name: item.name,
					code: "CATEGORY_OWNER",
					message: "Existing category belongs to another record type",
				});
				if (!(await notify(options.onFailure, progress(itemKey)))) {
					stop = true;
					break;
				}
				continue;
			}
		}

		const itemRecord: LibraryRecord =
			targetCategoryId === null
				? { ...item, categoryId: null }
				: { ...item, categoryId: targetCategoryId };
		group.push(itemRecord);
		if (existingItem) groupResolutions[itemKey] = itemAction;
		const before = library.exportSnapshot();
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
			failedCount += 1;
			failed.push({
				kind: item.kind,
				id: item.id,
				name: item.name,
				code: result.ok ? "IMPORT_RESULT_MISSING" : result.code,
				message: result.ok
					? "Repository import returned no result payload"
					: result.message,
			});
			if (!(await notify(options.onFailure, progress(itemKey)))) {
				stop = true;
				break;
			}
			continue;
		}
		if (result.value.imported > 0) {
			const nextProgress = { ...progress(itemKey), completed: completed + 1 };
			if (!(await notify(options.onCommit, nextProgress))) {
				failedCount += 1;
				await rollbackCurrent(before, itemKey);
				failed.push({
					kind: item.kind,
					id: item.id,
					name: item.name,
					code: "SAVE_FAILED",
					message: storageFailure ?? "Object commit could not be persisted",
				});
				stop = true;
				break;
			}
			completed += 1;
			imported += result.value.imported;
			skipped += result.value.skipped;
			mergeIdMap(result.value.idMap);
		} else {
			skipped += result.value.skipped;
			if (!(await notify(options.onFailure, progress(itemKey)))) {
				stop = true;
				break;
			}
		}
	}

	if (!stop) {
		for (const category of categories.values()) {
			const categoryKey = importRecordKey(category);
			if (!isSelected(categoryKey) || processedCategories.has(category.id)) continue;
			const targetId = importedIds[categoryKey] ?? category.id;
			const existing = library.get("category", targetId);
			const action = resolutions[categoryKey] ?? "skip";
			const hasExplicitCategoryResolution = Object.prototype.hasOwnProperty.call(
				resolutions,
				categoryKey,
			);
			if (
				action === "skip" &&
				((existing && targetId === category.id) || hasExplicitCategoryResolution)
			) {
				skipped += 1;
				if (!(await notify(options.onFailure, progress(categoryKey)))) {
					stop = true;
					break;
				}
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
			const before = library.exportSnapshot();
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
				failedCount += 1;
				failed.push({
					kind: "category",
					id: category.id,
					name: category.name,
					code: result.ok ? "IMPORT_RESULT_MISSING" : result.code,
					message: result.ok
						? "Repository import returned no result payload"
						: result.message,
				});
				if (!(await notify(options.onFailure, progress(categoryKey)))) {
					stop = true;
					break;
				}
				continue;
			}
			if (result.value.imported > 0) {
				const nextProgress = { ...progress(categoryKey), completed: completed + 1 };
				if (!(await notify(options.onCommit, nextProgress))) {
					failedCount += 1;
					await rollbackCurrent(before, categoryKey);
					failed.push({
						kind: "category",
						id: category.id,
						name: category.name,
						code: "SAVE_FAILED",
						message: storageFailure ?? "Category commit could not be persisted",
					});
					stop = true;
					break;
				}
				completed += 1;
				imported += result.value.imported;
				skipped += result.value.skipped;
				mergeIdMap(result.value.idMap);
			} else {
				skipped += result.value.skipped;
				if (!(await notify(options.onFailure, progress(categoryKey)))) {
					stop = true;
					break;
				}
			}
			processedCategories.add(category.id);
		}
	}

	if (!stop && (selected === null || selected.size > 0)) {
		const selectedItemKeys = new Set(selectedItems.map((record) => importRecordKey(record)));
		const recents = snapshot.recents
			.filter((event) => selectedItemKeys.has(`${event.kind}:${event.recordId}`))
			.map((event) => ({
				...event,
				recordId: importedIds[`${event.kind}:${event.recordId}`] ?? event.recordId,
			}));
		if (recents.length > 0) {
			const before = library.exportSnapshot();
			const result = library.importSnapshot(
				{
					schemaVersion: snapshot.schemaVersion,
					records: [],
					recents,
				},
				"merge",
			);
			if (!result.ok || !result.value) {
				failedCount += 1;
				failed.push({
					kind: "recents",
					id: "recents",
					name: "Recent activity",
					code: result.ok ? "IMPORT_RESULT_MISSING" : result.code,
					message: result.ok
						? "Repository import returned no result payload"
						: result.message,
				});
				await notify(options.onFailure, progress("recents"));
			} else {
				const nextProgress = { ...progress("recents"), completed: completed + 1 };
				if (!(await notify(options.onCommit, nextProgress))) {
					failedCount += 1;
					await rollbackCurrent(before, "recents");
					failed.push({
						kind: "recents",
						id: "recents",
						name: "Recent activity",
						code: "SAVE_FAILED",
						message: storageFailure ?? "Recent activity commit could not be persisted",
					});
					stop = true;
				} else {
					completed += 1;
				}
			}
		}
	}

	return {
		ok: true,
		imported,
		skipped,
		failed,
		idMap: importedIds,
		persisted,
		storageFailure,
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

/** Discrete replace: honor selectedKeys; optional preserveKeys keep live-library rows. */
export function filterSnapshotBySelectedKeys(
	snapshot: LibrarySnapshot,
	selectedKeys: readonly string[],
	preserveKeys: readonly string[] = [],
): LibrarySnapshot {
	const selected = new Set([...selectedKeys, ...preserveKeys]);
	const selectedRecords = snapshot.records.filter((record) =>
		selected.has(importRecordKey(record)),
	);
	const neededCategoryIds = new Set(
		selectedRecords
			.filter(
				(record) =>
					(record.kind === "palette" || record.kind === "background") &&
					record.categoryId !== null,
			)
			.map((record) => record.categoryId as string),
	);
	const records = snapshot.records.filter(
		(record) =>
			selected.has(importRecordKey(record)) ||
			(record.kind === "category" && neededCategoryIds.has(record.id)),
	);
	const recordIds = new Set(records.map((record) => record.id));
	return {
		...snapshot,
		records,
		recents: snapshot.recents.filter((event) => recordIds.has(event.recordId)),
		...(snapshot.trashRecords
			? { trashRecords: snapshot.trashRecords.filter((e) => recordIds.has(e.recordId)) }
			: {}),
		...(snapshot.activityEvents
			? {
					activityEvents: snapshot.activityEvents.filter(
						(event) => event.recordId === null || recordIds.has(event.recordId),
					),
				}
			: {}),
		...(snapshot.objectVersions
			? {
					objectVersions: snapshot.objectVersions.filter((v) =>
						recordIds.has(v.recordId),
					),
				}
			: {}),
		undoEntries: [],
		redoEntries: [],
	};
}
