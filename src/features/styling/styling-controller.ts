/**
 * Feature-level styling controller (Stage 4.8 lifecycle orchestration).
 * Holds the current StyleSession and supports independent palette/background updates.
 * Persistence/UI are out of scope for Stage 4.
 */

import {
	createStyleSession,
	replaceBackground,
	replacePalette,
	type SessionInput,
	type StyleSession,
} from "../../core/visualization/apply";
import type { ValidationIssue } from "../../core/palette/types";

export interface StylingControllerState {
	readonly session: StyleSession | null;
	readonly lastPaletteData: unknown | null;
	readonly lastBackgroundData: unknown | null;
	readonly diagnostics: readonly ValidationIssue[];
}

export class StylingController {
	private session: StyleSession | null = null;
	private lastPaletteData: unknown | null = null;
	private lastBackgroundData: unknown | null = null;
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

	/**
	 * Apply both palette and background (initial activation).
	 */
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

	/**
	 * Change palette only; background data unchanged.
	 */
	setPalette(paletteData: unknown): boolean {
		if (this.lastBackgroundData === null) {
			this.diagnostics = [
				{
					code: "CTRL_NO_BACKGROUND",
					severity: "error",
					path: "background",
					message: "Cannot set palette before a background is active",
					safeAction: "reject",
				},
			];
			return false;
		}
		const result = replacePalette(this.lastBackgroundData, paletteData, this.baseOptions);
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.session = result.session;
		this.lastPaletteData = paletteData;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/**
	 * Change background only; palette data unchanged.
	 */
	setBackground(backgroundData: unknown): boolean {
		if (this.lastPaletteData === null) {
			this.diagnostics = [
				{
					code: "CTRL_NO_PALETTE",
					severity: "error",
					path: "palette",
					message: "Cannot set background before a palette is active",
					safeAction: "reject",
				},
			];
			return false;
		}
		const result = replaceBackground(this.lastPaletteData, backgroundData, this.baseOptions);
		if (!result.ok) {
			this.diagnostics = [...result.paletteIssues, ...result.backgroundIssues];
			return false;
		}
		this.session = result.session;
		this.lastBackgroundData = backgroundData;
		this.diagnostics = [...result.session.plan.diagnostics];
		return true;
	}

	/** Drop session (plugin unload / note close). */
	deactivate(): void {
		this.session = null;
		this.lastPaletteData = null;
		this.lastBackgroundData = null;
		this.diagnostics = [];
	}
}
