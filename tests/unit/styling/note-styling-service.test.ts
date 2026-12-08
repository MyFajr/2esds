import { describe, expect, it } from "vitest";
import { MemoryLibraryRepository } from "../../../src/features/persistence/library-repository";
import { StylingController } from "../../../src/features/styling/styling-controller";
import { NoteStylingService } from "../../../src/features/styling/note-styling-service";
import {
	normalizeNoteAssignments,
	withNoteBackground,
	withNotePalette,
	type NoteAssignmentsData,
} from "../../../src/features/styling/note-assignments";
import type { StyleSession } from "../../../src/core/visualization/apply";
import paletteFixture from "../../fixtures/palettes/valid-palette-v2-stage2-ids.json";
import backgroundFixture from "../../fixtures/backgrounds/valid-background-multi-layer.json";

const PALETTE_DATA: Record<string, unknown> = { ...paletteFixture };
const BACKGROUND_DATA: Record<string, unknown> = { ...backgroundFixture };

interface Harness {
	service: NoteStylingService;
	controller: StylingController;
	library: MemoryLibraryRepository;
	sessions: Array<StyleSession | null>;
	saves: NoteAssignmentsData[];
	saveControl: { failNext: number; failAll: boolean };
	setActive(path: string | null): void;
}

function emptyAssignments(): NoteAssignmentsData {
	const normalized = normalizeNoteAssignments(undefined);
	if (!normalized.ok) throw new Error("unreachable");
	return normalized.value;
}

function makeHarness(initialSaved?: NoteAssignmentsData): Harness {
	const library = new MemoryLibraryRepository();
	const paletteOutcome = library.createPalette({
		name: "Study",
		roleColors: { definition: "#3366cc" },
	});
	const backgroundOutcome = library.createBackground({ name: "Paper", baseColor: "#f5f5f5" });
	expect(paletteOutcome.ok).toBe(true);
	expect(backgroundOutcome.ok).toBe(true);
	const controller = new StylingController();
	let activePath: string | null = null;
	let savedState: NoteAssignmentsData = initialSaved ?? emptyAssignments();
	const sessions: Array<StyleSession | null> = [];
	const saves: NoteAssignmentsData[] = [];
	const saveControl = { failNext: 0, failAll: false };
	const service = new NoteStylingService(
		{
			getActiveNotePath: () => activePath,
			getRecordData: (kind, id) => {
				const record = library.get(kind, id);
				if (!record || record.trashedAt !== null) return null;
				if (record.kind === "palette") {
					return {
						...PALETTE_DATA,
						id: record.id,
						name: record.name,
						notes: record.notes,
					};
				}
				if (record.kind === "background") {
					return {
						...BACKGROUND_DATA,
						id: record.id,
						name: record.name,
						notes: record.notes,
					};
				}
				return null;
			},
			controller,
			onSessionChanged: (session) => {
				sessions.push(session);
			},
			loadSaved: () => savedState,
			save: (data) => {
				saves.push(data);
				if (saveControl.failAll || saveControl.failNext > 0) {
					if (saveControl.failNext > 0) saveControl.failNext -= 1;
					return Promise.resolve(false);
				}
				savedState = data;
				return Promise.resolve(true);
			},
		},
		savedState,
	);
	return {
		service,
		controller,
		library,
		sessions,
		saves,
		saveControl,
		setActive: (path) => {
			activePath = path;
		},
	};
}

describe("note styling service", () => {
	it("previews a draft on the current note without persisting anything", () => {
		const h = makeHarness();
		h.setActive("notes/today.md");
		const result = h.service.previewDraft("palette", PALETTE_DATA, null);
		expect(result.ok).toBe(true);
		expect(h.controller.getState().session).not.toBeNull();
		expect(h.service.getPending()).toEqual({
			path: "notes/today.md",
			paletteId: null,
			backgroundId: null,
		});
		expect(h.saves).toHaveLength(0);
		expect(h.service.getSavedData().notes["notes/today.md"]).toBeUndefined();
	});

	it("fails preview when no note is active", () => {
		const h = makeHarness();
		const result = h.service.previewDraft("palette", PALETTE_DATA, null);
		expect(result.ok).toBe(false);
		expect(h.controller.getState().session).toBeNull();
	});

	it("commits the pending preview only on save", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		h.setActive("notes/today.md");
		h.service.previewDraft("palette", PALETTE_DATA, paletteRecord.id);
		expect(h.saves).toHaveLength(0);
		const committed = await h.service.commitPending("palette", paletteRecord.id);
		expect(committed).toBe(true);
		expect(h.saves).toHaveLength(1);
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: paletteRecord.id,
			backgroundId: null,
		});
		expect(h.service.getPending()).toBeNull();
	});

	it("unapply clears only its own branch and persists immediately", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		const backgroundRecord = h.library.list("background")[0]!;
		h.setActive("notes/today.md");
		h.service.previewDraft("palette", PALETTE_DATA, paletteRecord.id);
		await h.service.commitPending("palette", paletteRecord.id);
		h.service.previewDraft("background", BACKGROUND_DATA, backgroundRecord.id);
		await h.service.commitPending("background", backgroundRecord.id);

		const result = await h.service.unapply("palette");
		expect(result.ok).toBe(true);
		const state = h.controller.getState();
		expect(state.lastPaletteData).toBeNull();
		expect(state.lastBackgroundData).not.toBeNull();
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: null,
			backgroundId: backgroundRecord.id,
		});
	});

	it("unapply with nothing applied reports a warning and does not persist", async () => {
		const h = makeHarness();
		h.setActive("notes/today.md");
		const result = await h.service.unapply("background");
		expect(result.ok).toBe(false);
		expect(h.saves).toHaveLength(0);
	});

	it("restores saved assignments when the note becomes active again", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		const backgroundRecord = h.library.list("background")[0]!;
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/today.md", paletteRecord.id);
		saved = withNoteBackground(saved, "notes/today.md", backgroundRecord.id);
		const service = new NoteStylingService(
			{
				getActiveNotePath: () => "notes/today.md",
				getRecordData: (kind, id) => {
					const record = h.library.get(kind, id);
					if (!record || record.trashedAt !== null) return null;
					if (record.kind === "palette") {
						return {
							...PALETTE_DATA,
							id: record.id,
							name: record.name,
							notes: record.notes,
						};
					}
					if (record.kind === "background") {
						return {
							...BACKGROUND_DATA,
							id: record.id,
							name: record.name,
							notes: record.notes,
						};
					}
					return null;
				},
				controller: h.controller,
				onSessionChanged: () => {},
				loadSaved: () => saved,
				save: async (data) => {
					saved = data;
					return true;
				},
			},
			saved,
		);
		await service.restoreForActiveNote();
		const state = h.controller.getState();
		expect(state.lastPaletteData).not.toBeNull();
		expect(state.lastBackgroundData).not.toBeNull();
		expect(state.session?.paletteId).toBe(paletteRecord.id);
		expect(state.session?.backgroundId).toBe(backgroundRecord.id);
	});

	it("keeps notes isolated: switching notes drops the previous note's session", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/a.md", paletteRecord.id);
		let currentPath: string | null = "notes/a.md";
		const service = new NoteStylingService(
			{
				getActiveNotePath: () => currentPath,
				getRecordData: (kind, id) => {
					const record = h.library.get(kind, id);
					if (!record || record.trashedAt !== null || record.kind !== "palette")
						return null;
					return {
						...PALETTE_DATA,
						id: record.id,
						name: record.name,
						notes: record.notes,
					};
				},
				controller: h.controller,
				onSessionChanged: () => {},
				loadSaved: () => saved,
				save: async (data) => {
					saved = data;
					return true;
				},
			},
			saved,
		);
		await service.restoreForActiveNote();
		expect(h.controller.getState().session).not.toBeNull();
		currentPath = "notes/b.md";
		await service.restoreForActiveNote();
		expect(h.controller.getState().session).toBeNull();
	});

	it("auto-cleans assignments whose records were deleted from the library", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/today.md", paletteRecord.id);
		const service = new NoteStylingService(
			{
				getActiveNotePath: () => "notes/today.md",
				getRecordData: () => null,
				controller: h.controller,
				onSessionChanged: () => {},
				loadSaved: () => saved,
				save: async (data) => {
					saved = data;
					return true;
				},
			},
			saved,
		);
		await service.restoreForActiveNote();
		expect(h.controller.getState().session).toBeNull();
		expect(service.getSavedData().notes["notes/today.md"]).toBeUndefined();
	});

	it("commitPending keeps the pending draft when assignment persistence fails", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		h.setActive("notes/today.md");
		h.service.previewDraft("palette", PALETTE_DATA, paletteRecord.id);
		h.saveControl.failNext = 1;
		const committed = await h.service.commitPending("palette", paletteRecord.id);
		expect(committed).toBe(false);
		expect(h.service.getSavedData().notes["notes/today.md"]).toBeUndefined();
		expect(h.service.getPending()).toEqual({
			path: "notes/today.md",
			paletteId: paletteRecord.id,
			backgroundId: null,
		});
		const retried = await h.service.commitPending("palette", paletteRecord.id);
		expect(retried).toBe(true);
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: paletteRecord.id,
			backgroundId: null,
		});
		expect(h.service.getPending()).toBeNull();
	});

	it("unapply rolls back the session and saved assignment when persistence fails", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		const backgroundRecord = h.library.list("background")[0]!;
		h.setActive("notes/today.md");
		h.service.previewDraft("palette", PALETTE_DATA, paletteRecord.id);
		await h.service.commitPending("palette", paletteRecord.id);
		h.service.previewDraft("background", BACKGROUND_DATA, backgroundRecord.id);
		await h.service.commitPending("background", backgroundRecord.id);
		const sessionsBefore = h.sessions.length;

		h.saveControl.failAll = true;
		const result = await h.service.unapply("palette");
		expect(result.ok).toBe(false);
		const state = h.controller.getState();
		expect(state.lastPaletteData).not.toBeNull();
		expect(state.lastBackgroundData).not.toBeNull();
		expect(state.session).not.toBeNull();
		expect(h.sessions.length).toBeGreaterThan(sessionsBefore);
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: paletteRecord.id,
			backgroundId: backgroundRecord.id,
		});

		h.saveControl.failAll = false;
		const retried = await h.service.unapply("palette");
		expect(retried.ok).toBe(true);
		expect(h.controller.getState().lastPaletteData).toBeNull();
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: null,
			backgroundId: backgroundRecord.id,
		});
	});

	it("handleRename and handleDelete roll back when persistence fails", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		h.setActive("notes/today.md");
		h.service.previewDraft("palette", PALETTE_DATA, paletteRecord.id);
		expect(await h.service.commitPending("palette", paletteRecord.id)).toBe(true);

		h.saveControl.failAll = true;
		await h.service.handleRename("notes/today.md", "notes/moved.md");
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: paletteRecord.id,
			backgroundId: null,
		});
		expect(h.service.getSavedData().notes["notes/moved.md"]).toBeUndefined();
		await h.service.handleDelete("notes/today.md");
		expect(h.service.getSavedData().notes["notes/today.md"]).toEqual({
			paletteId: paletteRecord.id,
			backgroundId: null,
		});
	});

	it("applySaved rolls back memory when assignment persistence fails", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		h.setActive("notes/today.md");
		h.saveControl.failNext = 1;
		const result = await h.service.applySaved("palette", paletteRecord.id);
		expect(result.ok).toBe(false);
		expect(h.service.getSavedData().notes["notes/today.md"]).toBeUndefined();
		expect(h.controller.getState().lastPaletteData).toBeNull();
		expect(h.controller.getState().session).toBeNull();
	});

	it("handles vault rename and delete through port callbacks", async () => {
		const h = makeHarness();
		const paletteRecord = h.library.list("palette")[0]!;
		let saved = emptyAssignments();
		saved = withNotePalette(saved, "notes/old.md", paletteRecord.id);
		const service = new NoteStylingService(
			{
				getActiveNotePath: () => null,
				getRecordData: () => null,
				controller: h.controller,
				onSessionChanged: () => {},
				loadSaved: () => saved,
				save: async (data) => {
					saved = data;
					return true;
				},
			},
			saved,
		);
		await service.handleRename("notes/old.md", "notes/new.md");
		expect(service.getSavedData().notes["notes/new.md"]).toBeDefined();
		expect(service.getSavedData().notes["notes/old.md"]).toBeUndefined();
		await service.handleDelete("notes/new.md");
		expect(service.getSavedData().notes["notes/new.md"]).toBeUndefined();
	});
});
