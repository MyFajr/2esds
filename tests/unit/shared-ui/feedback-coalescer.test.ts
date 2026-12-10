import { describe, expect, it } from "vitest";
import { FeedbackCoalescer } from "../../../src/features/shared-ui/feedback-coalescer";

describe("FeedbackCoalescer (RQ-SPEC57-127 error summary)", () => {
	it("passes through the first failure verbatim", () => {
		const coalescer = new FeedbackCoalescer(60000, () => 1000);
		expect(coalescer.record("warning", "Save failed")).toEqual({
			message: "Save failed",
			count: 1,
		});
	});

	it("merges identical repeated failures into one summary with a counter", () => {
		const coalescer = new FeedbackCoalescer(60000, () => 1000);
		coalescer.record("warning", "Save failed");
		expect(coalescer.record("warning", "Save failed")).toEqual({
			message: "Save failed (×2)",
			count: 2,
		});
		expect(coalescer.record("warning", "Save failed")).toEqual({
			message: "Save failed (×3)",
			count: 3,
		});
	});

	it("does not merge different failure messages", () => {
		const coalescer = new FeedbackCoalescer(60000, () => 1000);
		coalescer.record("warning", "Save failed");
		expect(coalescer.record("warning", "Reload failed")).toEqual({
			message: "Reload failed",
			count: 1,
		});
	});

	it("starts a fresh summary after the window expires", () => {
		let now = 1000;
		const coalescer = new FeedbackCoalescer(60000, () => now);
		coalescer.record("warning", "Save failed");
		coalescer.record("warning", "Save failed");
		now = 61000;
		expect(coalescer.record("warning", "Save failed")).toEqual({
			message: "Save failed",
			count: 1,
		});
	});

	it("resets the summary when a non-failure tone arrives", () => {
		const coalescer = new FeedbackCoalescer(60000, () => 1000);
		coalescer.record("warning", "Save failed");
		coalescer.record("success", "Saved");
		expect(coalescer.record("warning", "Save failed")).toEqual({
			message: "Save failed",
			count: 1,
		});
	});

	it("never modifies success or neutral tones", () => {
		const coalescer = new FeedbackCoalescer(60000, () => 1000);
		expect(coalescer.record("success", "Saved")).toEqual({ message: "Saved", count: 1 });
		expect(coalescer.record("neutral", "Ready")).toEqual({ message: "Ready", count: 1 });
	});
});
