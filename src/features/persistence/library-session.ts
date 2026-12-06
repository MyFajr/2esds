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
type PersistenceResult = { ok: boolean; code: string; message: string };

export class LibrarySession {
	private lastBackup: BackupArtifact | null = null;
	private recoveryPoint: BackupArtifact | null = null;
	private pendingPersistence: Promise<PersistenceResult> | null = null;
	private persistenceHealthy = true;
	private failureReason: string | null = null;

	constructor(
		private readonly library: LibraryRepository,
		private readonly catalogs: MemoryCatalogRepository,
		private readonly host: PluginDataHost | null = null,
		private readonly journal: OperationJournal | null = null,
	) {}

	setLastBackup(artifact: BackupArtifact | null): void {
		this.lastBackup = artifact;
	}

	get hasPersistenceHost(): boolean {
		return this.host !== null;
	}

	get isHealthy(): boolean {
		return this.persistenceHealthy;
	}

	get healthFailureReason(): string | null {
		return this.failureReason;
	}

	markUnhealthy(reason: string): void {
		this.persistenceHealthy = false;
		this.failureReason = reason;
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

	/** The persisted library is authoritative, including when it is empty. */
	syncCatalogFromLibrary(): void {
		const projected = catalogItemsFromLibrary(this.library);
		this.catalogs.replaceAll(projected);
	}

	/**
	 * Serialize every save path, including direct journal/backup writes.
	 * A failed write does not poison the queue; the caller decides whether a
	 * verified rollback succeeded or the session must be disabled.
	 */
	persist(): Promise<PersistenceResult> {
		if (!this.host) {
			return Promise.resolve({
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no save was performed",
			});
		}
		if (!this.persistenceHealthy) {
			return Promise.resolve({
				ok: false,
				code: "STORAGE_UNSAFE",
				message: this.failureReason ?? "Persistent storage is in an unsafe state; reload the plugin",
			});
		}

		const previous = this.pendingPersistence;
		const pending = previous
			? previous.then(
					() => this.persistNow(),
					() => this.persistNow(),
				)
			: this.persistNow();
		this.pendingPersistence = pending;
		return pending;
	}

	private async persistNow(): Promise<PersistenceResult> {
		if (!this.host) {
			return {
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no save was performed",
			};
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

	afterMutation(): Promise<PersistenceResult> {
		if (!this.host) {
			return Promise.resolve({
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no mutation can be committed",
			});
		}
		if (!this.persistenceHealthy) {
			return Promise.resolve({
				ok: false,
				code: "STORAGE_UNSAFE",
				message: this.failureReason ?? "Persistent storage is in an unsafe state; reload the plugin",
			});
		}
		return this.persist().then((result) => {
			if (result.ok) this.syncCatalogFromLibrary();
			return result;
		});
	}

	async flushPending(): Promise<PersistenceResult | null> {
		const pending = this.pendingPersistence;
		if (!pending) return null;
		const result = await pending;
		if (this.pendingPersistence === pending) this.pendingPersistence = null;
		return result;
	}
}
