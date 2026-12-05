import type { ImportConflictResolutions } from "./library-repository";
import type { ImportConflict, ImportObjectFailure } from "./package-import";

export interface PackageFileIO {
	pickZipFile(): Promise<Uint8Array | null>;
	saveZipFile(bytes: Uint8Array, filename: string): Promise<void>;
	chooseImportMode(): Promise<"merge" | "replace" | null>;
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
