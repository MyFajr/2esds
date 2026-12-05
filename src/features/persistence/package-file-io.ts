import type { ImportConflictResolutions } from "./library-repository";
import type { ImportConflict } from "./package-import";

export interface PackageFileIO {
	pickZipFile(): Promise<Uint8Array | null>;
	saveZipFile(bytes: Uint8Array, filename: string): Promise<void>;
	chooseImportMode(): Promise<"merge" | "replace" | null>;
	reviewConflicts(
		conflicts: readonly ImportConflict[],
	): Promise<ImportConflictResolutions | null>;
}
