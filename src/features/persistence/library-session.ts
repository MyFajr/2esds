import type { MemoryCatalogRepository } from "../catalogs/memory-catalog-repository";
import { catalogItemsFromLibrary } from "../catalogs/library-catalog-bridge";
import type { BackupArtifact } from "./backup-restore";
import type { LibraryRepository } from "./library-repository";
import type { OperationJournal } from "./operation-journal";
import { saveLibraryToPluginData, type PluginDataHost } from "./plugin-data-adapter";

type PersistenceResult = {
	ok: boolean;
	code: string;
	message: string;
	generation?: number;
};

export class LibrarySession {
	private lastBackup: BackupArtifact | null = null;
	private recoveryPoint: BackupArtifact | null = null;
	private pendingPersistence: Promise<PersistenceResult> | null = null;
	private persistenceHealthy = true;
	private failureReason: string | null = null;
	private generation: number;

	constructor(
		private readonly library: LibraryRepository,
		private readonly catalogs: MemoryCatalogRepository,
		private readonly host: PluginDataHost | null = null,
		private readonly journal: OperationJournal | null = null,
		initialGeneration = 0,
	) {
		this.generation = initialGeneration;
	}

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
		this.catalogs.replaceAll(catalogItemsFromLibrary(this.library));
	}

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
				message: this.failureReason ?? "Persistent storage is unsafe; reload the plugin",
			});
		}

		const previous = this.pendingPersistence;
		const pending = previous
			? previous.then(
					(result) => (result.ok ? this.persistNow() : result),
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
			const result = await saveLibraryToPluginData(
				this.host,
				this.library,
				this.lastBackup,
				this.journal?.list() ?? [],
				this.recoveryPoint,
				null,
				undefined,
				this.generation,
			);
			if (!this.persistenceHealthy) {
				return {
					ok: false,
					code: "GENERATION_CONFLICT",
					message:
						this.failureReason ??
						"Plugin data changed externally while the save was in progress",
				};
			}
			if (result.ok && result.generation !== undefined) {
				this.generation = result.generation;
			}
			return result;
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
				message: this.failureReason ?? "Persistent storage is unsafe; reload the plugin",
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
