import type { MemoryCatalogRepository } from "../catalogs/memory-catalog-repository";
import { catalogItemsFromLibrary } from "../catalogs/library-catalog-bridge";
import type { BackupArtifact } from "./backup-restore";
import type { LibraryRepository } from "./library-repository";
import type { OperationJournal } from "./operation-journal";
import { saveLibraryToPluginData, type PluginDataHost } from "./plugin-data-adapter";

/**
 * Keeps Stage 6 catalog projection and optional plugin-data durability in sync
 * after Stage 7 mutations.
 */
export class LibrarySession {
	private lastBackup: BackupArtifact | null = null;
	private recoveryPoint: BackupArtifact | null = null;
	private pendingPersistence: Promise<{ ok: boolean; code: string; message: string }> | null = null;

	constructor(
		private readonly library: LibraryRepository,
		private readonly catalogs: MemoryCatalogRepository,
		private readonly host: PluginDataHost | null = null,
		private readonly journal: OperationJournal | null = null,
	) {}

	setLastBackup(artifact: BackupArtifact | null): void {
		this.lastBackup = artifact;
	}

	getLastBackup(): BackupArtifact | null {
		return this.lastBackup;
	}

	setRecoveryPoint(artifact: BackupArtifact | null): void {
		this.recoveryPoint = artifact;
	}

	getRecoveryPoint(): BackupArtifact | null {
		return this.recoveryPoint;
	}

	/** Rebuild catalog from durable library; fall back to leaving demo seed if empty. */
	syncCatalogFromLibrary(): void {
		const projected = catalogItemsFromLibrary(this.library);
		if (projected.length === 0) return;
		this.catalogs.replaceAll(projected);
	}

	async persist(): Promise<{ ok: boolean; code: string; message: string }> {
		if (!this.host) {
			return { ok: true, code: "NO_HOST", message: "No plugin data host; skipped" };
		}
		try {
			return await saveLibraryToPluginData(
				this.host,
				this.library,
				this.lastBackup,
				this.journal?.list() ?? [],
				this.recoveryPoint,
			);
		} catch (error) {
			return {
				ok: false,
				code: "SAVE_FAILED",
				message: error instanceof Error ? error.message : "Plugin data save failed",
			};
		}
	}

	afterMutation(): Promise<{ ok: boolean; code: string; message: string }> {
		this.syncCatalogFromLibrary();
		const previous = this.pendingPersistence;
		const pending = previous
			? previous.then(
					() => this.persist(),
					() => this.persist(),
				)
			: this.persist();
		this.pendingPersistence = pending;
		return pending;
	}

	async flushPending(): Promise<{ ok: boolean; code: string; message: string } | null> {
		const pending = this.pendingPersistence;
		if (!pending) return null;
		const result = await pending;
		if (this.pendingPersistence === pending) this.pendingPersistence = null;
		return result;
	}
}
