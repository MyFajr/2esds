/**
 * Feature-level styling controller (Stage 4.8 lifecycle orchestration).
 * Palette and Background are independent branches; each may be applied or removed alone.
 */

import {
	createStyleSession,
	type SessionInput,
	type StyleSession,
} from "../../core/visualization/apply";
import type { ValidationIssue } from "../../core/palette/types";

export interface StylingControllerState {
	readonly session: StyleSession | null;
	readonly lastPaletteData: unknown;
	readonly lastBackgroundData: unknown;
	readonly diagnostics: readonly ValidationIssue[];
}

// prettier-ignore
export class StylingController {
	private session: StyleSession | null = null;
	private lastPaletteData: unknown = null;
	private lastBackgroundData: unknown = null;
	private diagnostics: ValidationIssue[] = [];
	private readonly baseOptions: Omit<SessionInput, "palette" | "background">;

	constructor(options?: Omit<SessionInput, "palette" | "background">) {
		this.baseOptions = options ?? {};
	}

	getState(): StylingControllerState {
		return {
			session: this.session,
			lastPaletteData: this.lastPaletteData,
			lastBackgroundData: this.lastBackgroundData,
			diagnostics: this.diagnostics,
		};
	}

	/** Apply both branches during initial activation. */
	activate(paletteData: unknown, backgroundData: unknown): boolean {
		const result = createStyleSession({
			palette: paletteData,
			background: backgroundData,
			...this.baseOptions,
		});
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.session = result.session;
		this.lastPaletteData = paletteData;
		this.lastBackgroundData = backgroundData;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Apply or replace Palette without requiring a Background. */
	setPalette(paletteData: unknown): boolean {
		const result = createStyleSession({
			palette: paletteData,
			...(this.lastBackgroundData === null ? {} : { background: this.lastBackgroundData }),
			...this.baseOptions,
		});
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.session = result.session;
		this.lastPaletteData = paletteData;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Apply or replace Background without requiring a Palette. */
	setBackground(backgroundData: unknown): boolean {
		const result = createStyleSession({
			background: backgroundData,
			...(this.lastPaletteData === null ? {} : { palette: this.lastPaletteData }),
			...this.baseOptions,
		});
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.session = result.session;
		this.lastBackgroundData = backgroundData;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Remove only Palette, preserving the active Background branch if present. */
	clearPalette(): boolean {
		if (this.lastPaletteData === null) return false;
		if (this.lastBackgroundData === null) {
			this.lastPaletteData = null;
			this.session = null;
			this.diagnostics = [];
			return true;
		}
		const result = createStyleSession({
			background: this.lastBackgroundData,
			...this.baseOptions,
		});
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.lastPaletteData = null;
		this.session = result.session;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Remove only Background, preserving the active Palette branch if present. */
	clearBackground(): boolean {
		if (this.lastBackgroundData === null) return false;
		if (this.lastPaletteData === null) {
			this.lastBackgroundData = null;
			this.session = null;
			this.diagnostics = [];
			return true;
		}
		const result = createStyleSession({
			palette: this.lastPaletteData,
			...this.baseOptions,
		});
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.lastBackgroundData = null;
		this.session = result.session;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Drop both branches (plugin unload / note close). */
	deactivate(): void {
		this.session = null;
		this.lastPaletteData = null;
		this.lastBackgroundData = null;
		this.diagnostics = [];
	}
};
