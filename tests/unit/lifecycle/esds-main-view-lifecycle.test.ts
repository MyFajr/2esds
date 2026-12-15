import { describe, expect, it, vi } from "vitest";

vi.mock("obsidian", () => ({
	ItemView: class ItemView {},
	WorkspaceLeaf: class WorkspaceLeaf {},
	setIcon: vi.fn(),
}));

import { EsdsMainView } from "../../../src/platform/obsidian/view/esds-main-view";

describe("ESDS ItemView lifecycle contract", () => {
	it("unsubscribes navigation updates and releases the root on close", async () => {
		const unsubscribe = vi.fn();
		const view = Object.create(EsdsMainView.prototype) as EsdsMainView;
		Object.assign(view, {
			unsubscribe,
			rootEl: { isConnected: true },
		});

		await view.onClose();

		expect(unsubscribe).toHaveBeenCalledTimes(1);
		expect((view as unknown as { unsubscribe: (() => void) | null }).unsubscribe).toBeNull();
		expect((view as unknown as { rootEl: HTMLElement | null }).rootEl).toBeNull();
	});

	it("keeps close idempotent when the view has no active subscription", async () => {
		const view = Object.create(EsdsMainView.prototype) as EsdsMainView;
		Object.assign(view, { unsubscribe: null, rootEl: null });

		await expect(view.onClose()).resolves.toBeUndefined();
		await expect(view.onClose()).resolves.toBeUndefined();

		expect((view as unknown as { unsubscribe: (() => void) | null }).unsubscribe).toBeNull();
		expect((view as unknown as { rootEl: HTMLElement | null }).rootEl).toBeNull();
	});
});
