import { describe, expect, it } from "vitest";
import { ActivityLog } from "../../../src/features/persistence/activity-log";

describe("ActivityLog", () => {
	it("keeps a bounded newest-first list", () => {
		const log = new ActivityLog(3);
		log.append({ actionId: "a", code: "1", message: "one", ok: true });
		log.append({ actionId: "b", code: "2", message: "two", ok: true });
		log.append({ actionId: "c", code: "3", message: "three", ok: false });
		log.append({ actionId: "d", code: "4", message: "four", ok: true });
		expect(log.list()).toHaveLength(3);
		expect(log.list()[0]?.actionId).toBe("d");
	});
});
