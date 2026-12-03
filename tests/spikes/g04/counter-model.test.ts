import { describe, expect, it } from "vitest";
import {
	formatCounterLabel,
	reduceCounter,
} from "../../../src/spikes/g04/counter-model";

describe("G-04 vanilla UI spike interaction model", () => {
	it("increments without hidden state", () => {
		expect(reduceCounter(0, "increment")).toBe(1);
		expect(reduceCounter(4, "increment")).toBe(5);
	});

	it("resets to the initial state", () => {
		expect(reduceCounter(7, "reset")).toBe(0);
	});

	it("formats a stable visible status label", () => {
		expect(formatCounterLabel(3)).toBe("Interactions: 3");
	});

	it("rejects invalid counter state", () => {
		expect(() => reduceCounter(-1, "increment")).toThrow(RangeError);
		expect(() => reduceCounter(Number.NaN, "reset")).toThrow(RangeError);
	});
});
