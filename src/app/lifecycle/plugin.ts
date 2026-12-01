import { Plugin } from "obsidian";

/**
 * Minimal entry point for the 2ESDS plugin.
 * Lifecycle only — no feature logic on this foundation stage.
 */
export class ESDSPlugin extends Plugin {
	override async onload(): Promise<void> {
		// Foundation stage: plugin loads cleanly without registering
		// commands, settings, or UI. Future features will be composed here.
	}

	override onunload(): void {
		// Resources registered via this.register* are cleaned automatically.
	}
}
