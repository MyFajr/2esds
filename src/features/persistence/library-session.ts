import type { MemoryCatalogRepository } from "../catalogs/memory-catalog-repository";
import { catalogItemsFromLibrary } from "../catalogs/library-catalog-bridge";
import type { BackupArtifact } from "./backup-restore";
import {
	MemoryLibraryRepository,
	type LibraryRepository,
	type LibrarySnapshot,
} from "./library-repository";
import type { OperationJournal, JournalEntry } from "./operation-journal";
import {
	loadLibraryFromPluginData,
	saveLibraryToPluginData,
	type PluginDataHost,
	type LoadLibraryResult,
} from "./plugin-data-adapter";

type PersistenceResult = {
	ok: boolean;
	code: string;
	message: string;
	generation?: number;
};

interface PersistenceState {
	readonly snapshot: LibrarySnapshot;
	readonly lastBackup: BackupArtifact | null;
	readonly recoveryPoint: BackupArtifact | null;
	readonly migrationBackup: BackupArtifact | null;
	readonly journalEntries: readonly JournalEntry[];
}

interface StagedLoad {
	readonly repository: MemoryLibraryRepository;
	readonly loaded: LoadLibraryResult;
	readonly snapshot: LibrarySnapshot;
}

export class LibrarySession {
	private lastBackup: BackupArtifact | null = null;
	private recoveryPoint: BackupArtifact | null = null;
	private migrationBackup: BackupArtifact | null = null;
	private pendingPersistence: Promise<PersistenceResult> | null = null;
	private persistenceHealthy = true;
	private failureReason: string | null = null;
	private generation: number;
	private committedState: PersistenceState;

	constructor(
		private readonly library: LibraryRepository,
		private readonly catalogs: MemoryCatalogRepository,
		private readonly host: PluginDataHost | null = null,
		private readonly journal: OperationJournal | null = null,
		initialGeneration = 0,
	) {
		this.generation = initialGeneration;
		this.committedState = this.capturePersistenceState();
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

	setMigrationBackup(artifact: BackupArtifact | null): void {
		this.migrationBackup = artifact;
	}

	getMigrationBackup(): BackupArtifact | null {
		return this.migrationBackup;
	}

	/** Set startup-loaded envelope state as the last confirmed durable state. */
	hydrateEnvelopeState(input: {
		lastBackup: BackupArtifact | null;
		recoveryPoint: BackupArtifact | null;
		migrationBackup: BackupArtifact | null;
	}): void {
		this.lastBackup = input.lastBackup;
		this.recoveryPoint = input.recoveryPoint;
		this.migrationBackup = input.migrationBackup;
		this.committedState = this.capturePersistenceState();
	}

	/** The persisted library is authoritative, including when it is empty. */
	syncCatalogFromLibrary(): void {
		this.catalogs.replaceAll(catalogItemsFromLibrary(this.library));
	}

	private capturePersistenceState(): PersistenceState {
		return {
			snapshot: this.library.exportSnapshot(),
			lastBackup: this.lastBackup,
			recoveryPoint: this.recoveryPoint,
			migrationBackup: this.migrationBackup,
			journalEntries: this.journal?.list() ?? [],
		};
	}

	private commitPersistenceState(state: PersistenceState, generation: number): void {
		this.generation = generation;
		this.committedState = state;
	}

	private syncCatalogFromSnapshot(snapshot: LibrarySnapshot): boolean {
		const staged = new MemoryLibraryRepository();
		const imported = staged.importSnapshot(snapshot, "replace");
		if (!imported.ok) {
			this.markUnhealthy(
				"Committed snapshot could not be projected into catalog: " + imported.message,
			);
			return false;
		}
		this.catalogs.replaceAll(catalogItemsFromLibrary(staged));
		return true;
	}

	private rollbackToCommitted(): boolean {
		const restored = this.library.importSnapshot(this.committedState.snapshot, "replace");
		if (!restored.ok) {
			this.markUnhealthy(
				"Persistence failed and the last confirmed library snapshot could not be restored: " +
					restored.message,
			);
			return false;
		}
		this.lastBackup = this.committedState.lastBackup;
		this.recoveryPoint = this.committedState.recoveryPoint;
		this.migrationBackup = this.committedState.migrationBackup;
		this.journal?.hydrate(this.committedState.journalEntries);
		this.syncCatalogFromLibrary();
		return true;
	}

	private async loadStaging(): Promise<
		{ ok: true; value: StagedLoad } | { ok: false; result: PersistenceResult }
	> {
		if (!this.host) {
			return {
				ok: false,
				result: {
					ok: false,
					code: "NO_HOST",
					message: "Persistent storage host is unavailable; no refresh was performed",
				},
			};
		}
		const repository = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(this.host, repository);
		if (!loaded.ok) {
			return {
				ok: false,
				result: { ok: false, code: loaded.code, message: loaded.message },
			};
		}
		if (loaded.appliedMigrations.length > 0) {
			return {
				ok: false,
				result: {
					ok: false,
					code: "MIGRATION_REQUIRED",
					message:
						"Stored library requires schema migration; restart the plugin so the verified migration and backup flow can run",
				},
			};
		}
		return {
			ok: true,
			value: { repository, loaded, snapshot: repository.exportSnapshot() },
		};
	}

	private applyStagedLoad(staged: StagedLoad): PersistenceResult {
		const imported = this.library.importSnapshot(staged.snapshot, "replace");
		if (!imported.ok) {
			return { ok: false, code: imported.code, message: imported.message };
		}
		this.generation = staged.loaded.generation;
		this.lastBackup = staged.loaded.lastBackup;
		this.recoveryPoint = staged.loaded.recoveryPoint;
		this.migrationBackup = staged.loaded.migrationBackup;
		this.journal?.hydrate(staged.loaded.journalEntries);
		this.committedState = this.capturePersistenceState();
		this.persistenceHealthy = true;
		this.failureReason = null;
		this.syncCatalogFromLibrary();
		return {
			ok: true,
			code: "RELOADED",
			message:
				"Library reloaded from authoritative plugin storage and catalog readback verified",
			generation: this.generation,
		};
	}

	/** Re-read authoritative plugin data without overwriting a newer generation. */
	async reloadFromHost(): Promise<PersistenceResult> {
		await this.flushPending();
		const staged = await this.loadStaging();
		if (!staged.ok) return staged.result;
		if (staged.value.loaded.generation < this.generation) {
			const message =
				"Stored generation is older than this session's last confirmed generation; no in-memory data was replaced";
			this.markUnhealthy(message);
			return { ok: false, code: "GENERATION_CONFLICT", message };
		}
		const stagedText = JSON.stringify(staged.value.snapshot);
		const committedText = JSON.stringify(this.committedState.snapshot);
		if (staged.value.loaded.generation === this.generation && stagedText !== committedText) {
			const message =
				"Stored content differs without a newer generation; no in-memory data was replaced";
			this.markUnhealthy(message);
			return { ok: false, code: "GENERATION_CONFLICT", message };
		}
		return this.applyStagedLoad(staged.value);
	}

	private async reconcileUncertainWrite(
		expectedState: PersistenceState,
	): Promise<PersistenceResult> {
		const staged = await this.loadStaging();
		if (!staged.ok) return staged.result;
		const stagedState: PersistenceState = {
			snapshot: staged.value.snapshot,
			lastBackup: staged.value.loaded.lastBackup,
			recoveryPoint: staged.value.loaded.recoveryPoint,
			migrationBackup: staged.value.loaded.migrationBackup,
			journalEntries: staged.value.loaded.journalEntries,
		};
		const stagedText = JSON.stringify(stagedState);
		const expectedText = JSON.stringify(expectedState);
		const committedText = JSON.stringify(this.committedState);
		if (
			stagedText === expectedText &&
			(staged.value.loaded.generation > this.generation ||
				(expectedText === committedText &&
					staged.value.loaded.generation === this.generation))
		) {
			const applied = this.applyStagedLoad(staged.value);
			return applied.ok
				? {
						...applied,
						code: "RECONCILED",
						message:
							"Uncertain save outcome reconciled: the complete persistence envelope is durable",
					}
				: applied;
		}
		if (stagedText === committedText && staged.value.loaded.generation === this.generation) {
			this.applyStagedLoad(staged.value);
			return {
				ok: false,
				code: "NOT_COMMITTED",
				message:
					"The previous committed persistence envelope remains stored; the attempted mutation was not saved",
			};
		}
		if (staged.value.loaded.generation > this.generation) {
			const applied = this.applyStagedLoad(staged.value);
			return applied.ok
				? {
						ok: false,
						code: "GENERATION_CONFLICT",
						message:
							"A newer external generation was loaded; the attempted mutation was not replayed",
						generation: this.generation,
					}
				: applied;
		}
		return {
			ok: false,
			code: "RECONCILE_CONFLICT",
			message:
				"Readback differs from both the attempted and last confirmed persistence envelopes; session remains unsafe",
		};
	}

	persist(): Promise<PersistenceResult> {
		if (!this.host) {
			this.rollbackToCommitted();
			return Promise.resolve({
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no save was performed",
			});
		}
		if (!this.persistenceHealthy) {
			this.rollbackToCommitted();
			return Promise.resolve({
				ok: false,
				code: "STORAGE_UNSAFE",
				message: this.failureReason ?? "Persistent storage is unsafe; reload the plugin",
			});
		}

		const state = this.capturePersistenceState();
		const previous = this.pendingPersistence;
		const pending = previous
			? previous.then(
					(result) => (result.ok ? this.persistNow(state) : result),
					() => this.persistNow(state),
				)
			: this.persistNow(state);
		const tracked = pending.finally(() => {
			if (this.pendingPersistence === tracked) this.pendingPersistence = null;
		});
		this.pendingPersistence = tracked;
		return tracked;
	}

	private async persistNow(state: PersistenceState): Promise<PersistenceResult> {
		if (!this.host) {
			this.rollbackToCommitted();
			return {
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no save was performed",
			};
		}
		if (!this.persistenceHealthy) {
			this.rollbackToCommitted();
			return {
				ok: false,
				code: "STORAGE_UNSAFE",
				message: this.failureReason ?? "Persistent storage is unsafe; reload the plugin",
			};
		}
		try {
			const result = await saveLibraryToPluginData(
				this.host,
				this.library,
				state.lastBackup,
				state.journalEntries,
				state.recoveryPoint,
				state.migrationBackup,
				state.snapshot,
				this.generation,
			);
			if (result.ok && result.generation !== undefined && this.persistenceHealthy) {
				this.commitPersistenceState(state, result.generation);
				this.syncCatalogFromSnapshot(state.snapshot);
				return result;
			}
			if (result.ok && result.generation === undefined) {
				this.rollbackToCommitted();
				const message = "Storage write returned success without a verified generation";
				this.markUnhealthy(message);
				return { ok: false, code: "GENERATION_MISSING", message };
			}
			if (
				result.code === "OUTCOME_UNKNOWN" ||
				result.code === "SAVE_FAILED" ||
				result.code === "LOAD_FAILED" ||
				result.code === "GENERATION_CONFLICT" ||
				!this.persistenceHealthy
			) {
				const reconciled = await this.reconcileUncertainWrite(state);
				if (reconciled.ok) return reconciled;
				if (reconciled.code === "NOT_COMMITTED") {
					this.rollbackToCommitted();
					return result;
				}
				if (reconciled.code === "GENERATION_CONFLICT") return reconciled;
				this.rollbackToCommitted();
				this.markUnhealthy(reconciled.message || result.message);
				return result.code === "OUTCOME_UNKNOWN" ? result : reconciled;
			}
			this.rollbackToCommitted();
			this.markUnhealthy(result.message);
			return result;
		} catch (error) {
			this.rollbackToCommitted();
			this.markUnhealthy(error instanceof Error ? error.message : "Plugin data save failed");
			return {
				ok: false,
				code: "SAVE_FAILED",
				message: error instanceof Error ? error.message : "Plugin data save failed",
			};
		}
	}

	afterMutation(): Promise<PersistenceResult> {
		if (!this.host) {
			this.rollbackToCommitted();
			return Promise.resolve({
				ok: false,
				code: "NO_HOST",
				message: "Persistent storage host is unavailable; no mutation can be committed",
			});
		}
		if (!this.persistenceHealthy) {
			this.rollbackToCommitted();
			return Promise.resolve({
				ok: false,
				code: "STORAGE_UNSAFE",
				message: this.failureReason ?? "Persistent storage is unsafe; reload the plugin",
			});
		}
		return this.persist();
	}

	async flushPending(): Promise<PersistenceResult | null> {
		const pending = this.pendingPersistence;
		if (!pending) return null;
		const result = await pending;
		if (this.pendingPersistence === pending) this.pendingPersistence = null;
		return result;
	}
}
