import { describe, expect, it, vi } from "vitest";
import { NoteStylingService } from "../../src/features/styling/note-styling-service";
import type { NoteStylingPorts } from "../../src/features/styling/note-styling-service";
import type { NoteAssignmentsData } from "../../src/features/styling/note-assignments";

function makePorts(initial: NoteAssignmentsData = { version: 1, notes: {} }) {
	let saved: NoteAssignmentsData = initial;
	const controller = {
		setPalette: vi.fn(() => true),
		setBackground: vi.fn(() => true),
		clearPalette: vi.fn(() => true),
		clearBackground: vi.fn(() => true),
		deactivate: vi.fn(),
		getState: () => ({ session: null }),
	};
	const ports: NoteStylingPorts = {
		getActiveNotePath: () => "Notes/demo.md",
		getRecordData: (kind, id) =>
			kind === "palette"
				? { id, roleColors: { le: "#0ff" } }
				: { id, baseColor: "#111", layers: [] },
		controller: controller as unknown as NoteStylingPorts["controller"],
		onSessionChanged: vi.fn(),
		loadSaved: () => saved,
		save: async (data: NoteAssignmentsData) => {
			saved = data;
			return true;
		},
	};
	return { ports, getSaved: () => saved, controller };
}

describe("note assignment durable session reconstruction", () => {
	it("persists palette and restores after fresh service", async () => {
		const { ports, getSaved, controller } = makePorts();
		const first = new NoteStylingService(ports);
		const apply = await first.applySaved("palette", "pal-1");
		expect(apply.ok).toBe(true);
		expect(getSaved().notes["Notes/demo.md"]?.paletteId).toBe("pal-1");

		controller.setPalette.mockClear();
		const second = new NoteStylingService(ports, getSaved());
		await second.restoreForActiveNote();
		expect(controller.setPalette.mock.calls.length).toBeGreaterThan(0);
	});

	it("unapply palette leaves background assignment", async () => {
		const { ports, getSaved } = makePorts();
		const svc = new NoteStylingService(ports);
		await svc.applySaved("palette", "pal-1");
		await svc.applySaved("background", "bg-1");
		await svc.unapply("palette");
		const note = getSaved().notes["Notes/demo.md"];
		expect(note?.paletteId ?? null).toBeNull();
		expect(note?.backgroundId).toBe("bg-1");
	});
});
