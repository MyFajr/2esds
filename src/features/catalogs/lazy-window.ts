/**
 * Host-independent windowing for catalog pages.
 * Does not claim virtualization performance; only bounds DOM-bound page slices.
 */
export interface LazyWindow {
	readonly pageIndex: number;
	readonly pageSize: number;
	readonly start: number;
	readonly end: number;
}

export function computeLazyWindow(
	totalCount: number,
	pageIndex: number,
	pageSize: number,
): LazyWindow {
	const size = Math.max(1, pageSize);
	const maxIndex = totalCount === 0 ? 0 : Math.max(0, Math.ceil(totalCount / size) - 1);
	const index = Math.min(Math.max(0, pageIndex), maxIndex);
	const start = index * size;
	const end = Math.min(totalCount, start + size);
	return { pageIndex: index, pageSize: size, start, end };
}
