import type { MemoryCatalogRepository } from "../catalogs/memory-catalog-repository";
import { catalogItemsFromLibrary } from "../catalogs/library-catalog-bridge";
import type { LibraryRepository } from "./library-repository";
import { saveLibraryToPluginData, type PluginDataHost } from "./plugin-data-adapter";

/**
 * Keeps Stage 6 catalog projection and optional plugin-data durability in sync
 * after Stage 7 mutations.
 */
export class LibrarySession {
	constructor(
		private readonly library: LibraryRepository,
		private readonly catalogs: MemoryCatalogRepository,
		private readonly host: PluginDataHost | null = null,
	) {}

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
		return saveLibraryToPluginData(this.host, this.library);
	}

	async afterMutation(): Promise<void> {
		this.syncCatalogFromLibrary();
		await this.persist();
	}
}
