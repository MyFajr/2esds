import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import {
	loadLibraryFromPluginData,
	saveLibraryToPluginData,
	type PluginDataHost,
} from "../../../src/features/persistence/plugin-data-adapter";

class FakeHost implements PluginDataHost {
	data: unknown = null;
	async loadData(): Promise<unknown> {
		return this.data;
	}
	async saveData(data: unknown): Promise<void> {
		this.data = data;
	}
}

describe("plugin data adapter", () => {
	it("saves and reloads library without user vault notes", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		repo.createPalette({ name: "Persisted" });
		const save = await saveLibraryToPluginData(host, repo);
		expect(save.ok).toBe(true);
		const other = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, other);
		expect(load.ok).toBe(true);
		expect(other.list("palette")[0]?.name).toBe("Persisted");
	});

	it("treats empty plugin data as empty library", async () => {
		const host = new FakeHost();
		const repo = new MemoryLibraryRepository();
		const load = await loadLibraryFromPluginData(host, repo);
		expect(load.ok).toBe(true);
		expect(load.code).toBe("EMPTY");
	});
});
