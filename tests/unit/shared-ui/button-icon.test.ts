// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createButton } from "../../../src/features/shared-ui/components";
import type { UiLifecycleOwner } from "../../../src/features/shared-ui/contracts";

const owner: UiLifecycleOwner = {
	register: () => {},
};

describe("F05 createButton icon rendering", () => {
	it("renders icon span + label when iconKey is provided", () => {
		const btn = createButton(document, owner, {
			label: "Apply",
			iconKey: "check",
			accessibleName: "Apply palette",
		});
		expect(btn.getAttribute("aria-label")).toBe("Apply palette");
		const icon = btn.querySelector(".esds-ui-button-icon");
		const label = btn.querySelector(".esds-ui-button-label");
		expect(icon).not.toBeNull();
		expect(icon?.getAttribute("aria-hidden")).toBe("true");
		expect(label?.textContent).toBe("Apply");
	});

	it("delegates host icon rendering through the injected adapter", () => {
		const renderIcon = vi.fn();
		const adapterOwner: UiLifecycleOwner = {
			register: () => {},
			renderIcon,
		};
		const btn = createButton(document, adapterOwner, {
			label: "Apply",
			iconKey: "check",
		});
		expect(renderIcon).toHaveBeenCalledOnce();
		expect(renderIcon).toHaveBeenCalledWith(
			btn.querySelector(".esds-ui-button-icon"),
			"check",
		);
	});

	it("renders label only when iconKey is absent", () => {
		const btn = createButton(document, owner, { label: "Close" });
		expect(btn.querySelector(".esds-ui-button-icon")).toBeNull();
		expect(btn.querySelector(".esds-ui-button-label")?.textContent).toBe("Close");
	});
});

import { createIconButton } from "../../../src/features/shared-ui/components";

describe("F08 createIconButton", () => {
	it("requires accessible name and keeps 48px target class", () => {
		const btn = createIconButton(document, owner, {
			accessibleName: "Close dialog",
			iconKey: "x",
		});
		expect(btn.getAttribute("aria-label")).toBe("Close dialog");
		expect(btn.className).toContain("esds-ui-icon-button");
		expect(btn.querySelector(".esds-ui-button-icon")).not.toBeNull();
	});
});
