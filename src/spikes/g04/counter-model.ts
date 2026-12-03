/**
 * Pure interaction model used only by the disposable G-04 UI spike.
 * It has no Obsidian, DOM, persistence, or production-module dependencies.
 */
export type CounterAction = "increment" | "reset";

export function reduceCounter(current: number, action: CounterAction): number {
	if (!Number.isSafeInteger(current) || current < 0) {
		throw new RangeError("Counter must be a non-negative safe integer");
	}

	return action === "increment" ? current + 1 : 0;
}

export function formatCounterLabel(value: number): string {
	return "Interactions: " + value;
}
