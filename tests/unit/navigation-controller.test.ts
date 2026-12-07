import { describe, expect, it } from "vitest";
import { NavigationController } from "../../src/features/navigation/navigation-controller";

describe("NavigationController", () => {
	it("starts at library-home and navigates to palette library", () => {
		const nav = new NavigationController();
		expect(nav.getState().destination).toBe("library-home");
		nav.navigate("palette-library");
		expect(nav.getState().destination).toBe("palette-library");
		expect(nav.getState().libraryKind).toBe("palette");
	});

	it("increments query revision only when query text changes", () => {
		const nav = new NavigationController();
		nav.setQuery("abc");
		const rev = nav.getState().queryRevision;
		nav.setQuery("abc");
		expect(nav.getState().queryRevision).toBe(rev);
		nav.setQuery("abcd");
		expect(nav.getState().queryRevision).toBe(rev + 1);
	});

	it("goBack restores return destination", () => {
		const nav = new NavigationController();
		nav.navigate("palette-library");
		nav.navigate("palette-editor", { retainReturn: true });
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("palette-library");
	});

	it("requestExitEditor stays when draft is dirty unless forced", () => {
		const nav = new NavigationController();
		nav.navigate("palette-library");
		nav.navigate("palette-editor", { retainReturn: true, editorDraftId: "d1" });
		expect(nav.requestExitEditor(true)).toBe("stayed");
		expect(nav.getState().destination).toBe("palette-editor");
		expect(nav.requestExitEditor(true, true)).toBe("left");
		expect(nav.getState().destination).toBe("palette-library");
	});

	it("updates sort density layout and generation", () => {
		const nav = new NavigationController();
		const gen0 = nav.getState().renderGeneration;
		nav.setSortKey("updatedAt");
		nav.setDensity("compact");
		nav.setLayout("list");
		nav.toggleMetadata();
		expect(nav.getState().sortKey).toBe("updatedAt");
		expect(nav.getState().density).toBe("compact");
		expect(nav.getState().layout).toBe("list");
		expect(nav.getState().showMetadata).toBe(false);
		expect(nav.getState().renderGeneration).toBeGreaterThan(gen0);
	});

	it("tracks focused item for details surface", () => {
		const nav = new NavigationController();
		nav.setFocusedItem("pal-1");
		expect(nav.getState().focusedItemId).toBe("pal-1");
		nav.setFocusedItem(null);
		expect(nav.getState().focusedItemId).toBeNull();
	});

	it("notifies subscribers and supports unsubscribe", () => {
		const nav = new NavigationController();
		let hits = 0;
		const stop = nav.subscribe(() => {
			hits += 1;
		});
		nav.navigate("palette-library");
		expect(hits).toBe(1);
		stop();
		nav.navigate("background-library");
		expect(hits).toBe(1);
	});

	it("marks stale render generations", () => {
		const nav = new NavigationController();
		const gen = nav.nextRenderGeneration();
		expect(nav.isStale(gen)).toBe(false);
		nav.nextRenderGeneration();
		expect(nav.isStale(gen)).toBe(true);
	});
});

	it("Back falls back to library-home when history is empty", () => {
		const nav = new NavigationController();
		nav.navigate("palette-library");
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("library-home");
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("library-home");
	});

	it("Home → Palette Library → Back restores previous", () => {
		const nav = new NavigationController();
		nav.navigate("palette-library");
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("library-home");
	});

	it("Home → Background Library → Back restores previous", () => {
		const nav = new NavigationController();
		nav.navigate("background-library");
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("library-home");
	});

	it("multiple forward then multiple Back unwind history", () => {
		const nav = new NavigationController();
		nav.navigate("palette-library");
		nav.navigate("details-preview", { retainReturn: true });
		nav.navigate("activity-history");
		expect(nav.goBack()).toBe(true);
		expect(nav.goBack()).toBe(true);
		expect(nav.goBack()).toBe(true);
		expect(nav.goBack()).toBe(true);
	});

	it("Activity History → Back does not dead-end", () => {
		const nav = new NavigationController();
		nav.navigate("activity-history");
		expect(nav.goBack()).toBe(true);
		expect(nav.getState().destination).toBe("library-home");
	});
