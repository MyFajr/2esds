import type { ImportConflictResolutions } from "./library-repository";
import type { ImportConflict, ImportObjectFailure } from "./package-import";
import type { CategoryRecord, LibraryRecord } from "./types";
import type { ParsedZipPackage } from "./zip-container";

export interface ImportSelection {
	readonly selectedKeys: readonly string[];
	readonly categoryDestinations: Readonly<Record<string, string | null>>;
}

export interface ExportSelection {
	readonly ownerKind: "palette" | "background";
	readonly selectedKeys: readonly string[];
}

export interface PackageFileIO {
	pickZipFile(): Promise<Uint8Array | null>;
	reviewNestedArchives?(root: ParsedZipPackage): Promise<ParsedZipPackage | null>;
	saveZipFile(bytes: Uint8Array, filename: string): Promise<void>;
	chooseImportMode(): Promise<"merge" | "replace" | null>;
	reviewImportEntries?(
		records: readonly LibraryRecord[],
		categories: readonly CategoryRecord[],
	): Promise<ImportSelection | null>;
	reviewExportEntries?(
		records: readonly LibraryRecord[],
		ownerKind: "palette" | "background",
		preselectedKeys: readonly string[],
	): Promise<ExportSelection | null>;
	reviewConflicts(
		conflicts: readonly ImportConflict[],
	): Promise<ImportConflictResolutions | null>;
	showImportReport(report: ImportReport): Promise<void>;
}

export interface ImportReport {
	readonly imported: number;
	readonly skipped: number;
	readonly failed: readonly ImportObjectFailure[];
	readonly diagnostics: readonly {
		path: string;
		code: string;
		message: string;
	}[];
	readonly nestedArchives: readonly string[];
}
