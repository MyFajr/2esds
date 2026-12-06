import { describe, expect, it } from "vitest";
import {
	MemoryCatalogRepository,
	createDemoCatalogSeed,
} from "../../../src/features/catalogs/memory-catalog-repository";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { LibrarySession } from "../../../src/features/persistence/library-session";

describe("LibrarySession", () => {
	it("reports plugin-data persistence failures", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const host = {
			loadData: async () => null,
			saveData: async () => {
				throw new Error("quota exceeded");
			},
		};
		const session = new LibrarySession(library, catalogs, host);
		library.createPalette({ name: "Unsaved" });
		const result = await session.afterMutation();
		expect(result).toMatchObject({ ok: false, code: "SAVE_FAILED" });
		expect(result.message).toContain("quota exceeded");
	});

	it("projects library records into catalog after mutation sync", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		let stored: unknown = null;
		const session = new LibrarySession(library, catalogs, {
			loadData: async () => stored,
			saveData: async (data: unknown) => {
				stored = data;
			},
		});
		library.createPalette({ name: "Live" });
		await session.afterMutation();
		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.totalCount).toBe(1);
		expect(page.items[0]?.name).toBe("Live");
	});

	// prettier-ignore
	it("fails closed when no durable storage host is available", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository([]);
		const session = new LibrarySession(library, catalogs, null);
		const result = await session.afterMutation();
		expect(result).toMatchObject({ ok: false, code: "NO_HOST" });
		expect(catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		}).totalCount).toBe(0);
	});

	it("clears stale and demo catalog entries when the persisted library is empty", async () => {
		const library = new MemoryLibraryRepository();
		const catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
		const session = new LibrarySession(library, catalogs, null);

		session.syncCatalogFromLibrary();

		const page = catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		});
		expect(page.totalCount).toBe(0);
		expect(page.status).toBe("empty");
	});
});

it("does not report success when external data changes during a pending save", async () => {
	let stored: unknown = null;
	let releaseWrite!: () => void;
	const writeGate = new Promise<void>((resolve) => {
		releaseWrite = resolve;
	});
	const session = new LibrarySession(
		new MemoryLibraryRepository(),
		new MemoryCatalogRepository([]),
		{
			loadData: async () => stored,
			saveData: async (data: unknown) => {
				await writeGate;
				stored = data;
			},
		},
	);
	const pending = session.afterMutation();
	session.markUnhealthy("External sync changed plugin data");
	releaseWrite();
	const result = await pending;
	expect(result).toMatchObject({
		ok: false,
		code: "GENERATION_CONFLICT",
	});
});

it("serializes concurrent saves and publishes catalog changes only after storage confirms", async () => {
	const library = new MemoryLibraryRepository();
	const catalogs = new MemoryCatalogRepository([]);
	let stored: unknown = null;
	let activeWrites = 0;
	let maxActiveWrites = 0;
	let releaseWrite!: () => void;
	let writeStarted = false;
	const writeGate = new Promise<void>((resolve) => {
		releaseWrite = resolve;
	});
	const host = {
		loadData: async () => stored,
		saveData: async (data: unknown) => {
			activeWrites += 1;
			maxActiveWrites = Math.max(maxActiveWrites, activeWrites);
			writeStarted = true;
			await writeGate;
			stored = data;
			activeWrites -= 1;
		},
	};
	const session = new LibrarySession(library, catalogs, host);
	library.createPalette({ name: "Queued" });

	const first = session.afterMutation();
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(writeStarted).toBe(true);
	expect(
		catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		}).totalCount,
	).toBe(0);

	const second = session.persist();
	const third = session.afterMutation();
	releaseWrite();
	const results = await Promise.all([first, second, third]);
	expect(results.every((result) => result.ok)).toBe(true);
	expect(maxActiveWrites).toBe(1);
	expect(
		catalogs.query({
			libraryKind: "palette",
			queryText: "",
			categoryId: null,
			sortKey: "name",
			pageIndex: 0,
			pageSize: 10,
		}).totalCount,
	).toBe(1);
});

it("blocks future writes after an unresolved persistence failure", async () => {
	let saves = 0;
	const session = new LibrarySession(
		new MemoryLibraryRepository(),
		new MemoryCatalogRepository([]),
		{
			loadData: async () => null,
			saveData: async () => {
				saves += 1;
			},
		},
	);
	session.markUnhealthy("readback mismatch");
	const result = await session.afterMutation();
	expect(result).toMatchObject({ ok: false, code: "STORAGE_UNSAFE" });
	expect(saves).toBe(0);
	expect(session.isHealthy).toBe(false);
});
