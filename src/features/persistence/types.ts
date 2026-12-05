export type RecordKind = "palette" | "background" | "category";

export interface LibraryRecordMeta {
	readonly id: string;
	readonly kind: RecordKind;
	readonly name: string;
	readonly categoryId: string | null;
	readonly schemaVersion: number;
	readonly revision: number;
	readonly createdAt: number;
	readonly updatedAt: number;
	readonly favorite: boolean;
	readonly trashedAt: number | null;
}

export interface PaletteRecord extends LibraryRecordMeta {
	readonly kind: "palette";
	readonly notes: string;
	readonly roleColors: Readonly<Record<string, string>>;
	readonly tags: readonly string[];
}

export interface BackgroundRecord extends LibraryRecordMeta {
	readonly kind: "background";
	readonly notes: string;
	readonly baseColor: string;
	readonly layers: readonly { id: string; effectType: string; opacity: number; order: number }[];
	readonly tags: readonly string[];
}

export interface CategoryRecord extends LibraryRecordMeta {
	readonly kind: "category";
	readonly ownerKind: "palette" | "background";
	readonly order: number;
	readonly isPinned: boolean;
	readonly pinOrder: number;
	readonly isHidden: boolean;
	readonly coverItemId: string | null;
}

export type LibraryRecord = PaletteRecord | BackgroundRecord | CategoryRecord;

export interface RecentEvent {
	readonly id: string;
	readonly recordId: string;
	readonly kind: "palette" | "background";
	readonly eventType: "open" | "apply" | "use";
	readonly at: number;
}

export interface OperationOutcome<T = void> {
	readonly ok: boolean;
	readonly code: string;
	readonly value?: T;
	readonly message: string;
}

export const CURRENT_SCHEMA_VERSION = 1;
