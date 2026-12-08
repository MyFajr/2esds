/**
 * Deterministic category cover rendering from real category content.
 * Palette: stable ordered role-color mini canvas (not a text label).
 * Background: production background engine preview styles.
 */
import type { CatalogItem } from "../catalogs/types";
import type { BackgroundRecord, PaletteRecord } from "../persistence/types";
import { applyBackgroundPreviewStyles } from "./background-preview";
import { semanticClassIds } from "../../core/semantic-classes/ids";

export type CoverLibrary = {
	get(
		kind: "palette" | "background" | "category",
		id: string,
	): { kind: string; categoryId?: string | null; trashedAt?: number | null } | null | undefined;
};

export interface ResolveCoverOptions {
	readonly kind: "palette" | "background";
	readonly categoryId: string;
	readonly library?: CoverLibrary | null;
}

/**
 * Explicit cover is accepted only when the record exists, matches kind,
 * is not trashed, and either matches categoryId or is present in candidates.
 * Otherwise fall back to the first candidate by stable id.
 */
export function resolveCoverItemId(
	coverItemId: string | null | undefined,
	candidates: readonly CatalogItem[],
	options?: ResolveCoverOptions,
): string | null {
	if (coverItemId) {
		if (options?.library) {
			const record = options.library.get(options.kind, coverItemId);
			const notTrashed =
				record != null && (record.trashedAt == null || record.trashedAt === 0);
			const kindOk = record != null && record.kind === options.kind;
			const inCandidates = candidates.some((c) => c.ref.id === coverItemId);
			const categoryOk =
				record != null &&
				(record.categoryId == null ||
					record.categoryId === options.categoryId ||
					inCandidates);
			if (kindOk && notTrashed && categoryOk && (inCandidates || candidates.length === 0)) {
				return coverItemId;
			}
		} else if (candidates.some((c) => c.ref.id === coverItemId)) {
			return coverItemId;
		} else if (candidates.length === 0) {
			return coverItemId;
		}
	}
	if (candidates.length === 0) return null;
	const sorted = [...candidates].sort((a, b) => a.ref.id.localeCompare(b.ref.id));
	return sorted[0]?.ref.id ?? null;
}

/** Apply visual cover into host. Returns "palette" | "background" | "empty" | "text". */
export function renderCategoryCover(
	doc: Document,
	host: HTMLElement,
	kind: "palette" | "background",
	coverItemId: string | null,
	library: CoverLibrary | null | undefined,
	fallbackLabel: string | null,
): "palette" | "background" | "empty" | "text" {
	host.textContent = "";
	host.classList?.remove?.("is-empty");
	if (!coverItemId) {
		host.classList?.add?.("is-empty");
		host.textContent = "—";
		return "empty";
	}
	const record = library?.get(kind, coverItemId) ?? null;
	if (record && record.kind === "palette") {
		const colors = collectPaletteCoverColors(record as PaletteRecord);
		const canvas = doc.createElement("div");
		canvas.className = "esds-cover-canvas";
		canvas.setAttribute("data-esds-cover-kind", "palette");
		canvas.setAttribute("data-esds-cover-cells", String(colors.length));
		for (const color of colors) {
			const cell = doc.createElement("span");
			cell.className = "esds-cover-cell";
			cell.style.setProperty("background-color", color);
			canvas.appendChild(cell);
		}
		if (colors.length === 0) {
			host.classList?.add?.("is-empty");
			host.textContent = fallbackLabel ?? "—";
			return "text";
		}
		host.appendChild(canvas);
		return "palette";
	}
	if (record && record.kind === "background") {
		applyBackgroundPreviewStyles(host, record as BackgroundRecord);
		host.setAttribute("data-esds-cover-kind", "background");
		return "background";
	}
	host.textContent = fallbackLabel ?? coverItemId;
	return "text";
}

function collectPaletteCoverColors(record: PaletteRecord): string[] {
	const out: string[] = [];
	const payloadRoles = record.payload?.semanticRoles;
	if (payloadRoles) {
		for (const id of semanticClassIds) {
			const role = payloadRoles[id];
			if (role && typeof role.color === "string" && role.color) out.push(role.color);
			if (out.length >= 12) return out;
		}
	}
	const keys = Object.keys(record.roleColors).sort((a, b) => a.localeCompare(b));
	for (const key of keys) {
		const color = record.roleColors[key];
		if (typeof color === "string" && color) out.push(color);
		if (out.length >= 12) break;
	}
	return out;
}
