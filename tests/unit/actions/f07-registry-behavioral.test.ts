import { describe, expect, it } from "vitest";
import {
	ACTION_ID_SET,
	CANONICAL_ACTION_IDS,
} from "../../../src/features/actions/canonical-registry";
import type { ActionContext } from "../../../src/features/actions/types";
import { createUiRuntime } from "../../helpers/ui-harness";

const CTX: ActionContext = {
	hasPaletteSelection: false,
	hasBackgroundSelection: false,
	canApplyPreview: false,
	stageCeiling: 7,
};

describe("Cycle04 F07: registry behavioral evidence", () => {
	it("every canonical action id has a live handler in the wired runtime", () => {
		const ui = createUiRuntime();
		expect(CANONICAL_ACTION_IDS).toHaveLength(121);
		expect(ACTION_ID_SET.size).toBe(121);
		for (const id of CANONICAL_ACTION_IDS) {
			expect(ui.dispatcher.hasHandler(id), `missing handler: ${id}`).toBe(true);
		}
	});

	it("the deprecated alias routes to the trash.open handler behaviorally", async () => {
		const ui = createUiRuntime();
		const direct = await ui.dispatcher.dispatch("action.trash.open", CTX);
		expect(direct.tone).not.toBe("danger");
		const viaAlias = await ui.dispatcher.dispatch("action.library.open.trash", CTX);
		expect(viaAlias.tone).not.toBe("danger");
		expect(viaAlias).toEqual(direct);
	});

	it("unknown ids still fail honestly with a danger feedback", async () => {
		const ui = createUiRuntime();
		const result = await ui.dispatcher.dispatch("action.definitely.not.registered", CTX);
		expect(result.tone).toBe("danger");
		expect(result.message).toContain("Unknown action");
	});
});
