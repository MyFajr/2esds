/**
 * Shared UI contracts. Components emit intent; they never execute use cases.
 */
export interface UiLifecycleOwner {
	register(cleanup: () => void): void;
	/** Optional platform adapter; shared UI never imports or requires Obsidian. */
	renderIcon?(element: HTMLElement, iconKey: string): void;
}

/** A child listener scope that can be reset between DOM renders and disposed with its parent. */
export class UiLifecycleScope implements UiLifecycleOwner {
	private cleanups: Array<() => void> = [];
	private disposed = false;
	private parentDisposed = false;

	constructor(private readonly parent: UiLifecycleOwner) {
		parent.register(() => {
			this.parentDisposed = true;
			this.dispose();
		});
	}

	register(cleanup: () => void): void {
		if (this.disposed || this.parentDisposed) {
			cleanup();
			return;
		}
		this.cleanups.push(cleanup);
	}

	renderIcon(element: HTMLElement, iconKey: string): void {
		this.parent.renderIcon?.(element, iconKey);
	}

	/** Remove all current-render listeners while allowing the scope to be reused. */
	reset(): void {
		if (this.parentDisposed) return;
		this.dispose();
		this.disposed = false;
	}

	dispose(): void {
		if (this.disposed) return;
		this.disposed = true;
		const cleanups = this.cleanups.splice(0).reverse();
		for (const cleanup of cleanups) {
			try {
				cleanup();
			} catch {
				// Continue releasing the remaining listeners if one cleanup fails.
			}
		}
	}
}

export interface AccessibleLabelInput {
	readonly label: string;
	readonly accessibleName?: string;
}

export function resolveAccessibleName(input: AccessibleLabelInput): string {
	const name = input.accessibleName?.trim() || input.label.trim();
	if (!name) {
		throw new Error("An accessible name or visible label is required.");
	}
	return name;
}

export function buildDescribedByIds(...ids: readonly (string | undefined)[]): string | undefined {
	const normalized = [
		...new Set(ids.map((id) => id?.trim()).filter((id): id is string => Boolean(id))),
	];
	return normalized.length > 0 ? normalized.join(" ") : undefined;
}

/** Register a DOM listener under the owning Obsidian Component lifecycle. */
export function registerUiListener<K extends keyof HTMLElementEventMap>(
	owner: UiLifecycleOwner,
	element: HTMLElement,
	type: K,
	listener: (event: HTMLElementEventMap[K]) => void,
): void {
	const handler = listener as EventListener;
	element.addEventListener(type, handler);
	owner.register(() => element.removeEventListener(type, handler));
}
