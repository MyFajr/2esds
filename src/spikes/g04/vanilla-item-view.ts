/**
 * Disposable G-04 spike: native Obsidian ItemView + vanilla TypeScript/DOM.
 *
 * This module is deliberately not imported by src/main.ts and is not wired
 * into the production ESDSPlugin. It is an isolated technology experiment.
 */
import { ItemView, Plugin } from "obsidian";
import type { WorkspaceLeaf } from "obsidian";
import { formatCounterLabel, reduceCounter } from "./counter-model";

export const G04_SPIKE_VIEW_TYPE = "2esds-g04-vanilla-spike";
export const G04_SPIKE_COMMAND_ID = "g04-open-vanilla-obsidian-ui-spike";

export class G04VanillaItemView extends ItemView {
	private interactionCount = 0;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
	}

	override getViewType(): string {
		return G04_SPIKE_VIEW_TYPE;
	}

	override getDisplayText(): string {
		return "G-04 Vanilla UI Spike";
	}

	override getIcon(): string {
		return "puzzle";
	}

	override async onOpen(): Promise<void> {
		this.contentEl.empty();

		const root = this.contentEl.createDiv({ cls: "esds-g04-spike" });
		root.createEl("h2", { text: "Vanilla TypeScript + Obsidian API" });
		root.createEl("p", {
			text: "Disposable UI experiment. No production state or user data is accessed.",
		});

		const status = root.createEl("p", {
			text: formatCounterLabel(this.interactionCount),
		});
		const incrementButton = root.createEl("button", { text: "Increment" });
		const resetButton = root.createEl("button", { text: "Reset" });

		this.registerDomEvent(incrementButton, "click", () => {
			this.interactionCount = reduceCounter(this.interactionCount, "increment");
			status.setText(formatCounterLabel(this.interactionCount));
		});

		this.registerDomEvent(resetButton, "click", () => {
			this.interactionCount = reduceCounter(this.interactionCount, "reset");
			status.setText(formatCounterLabel(this.interactionCount));
		});
	}

	override async onClose(): Promise<void> {
		this.interactionCount = 0;
		this.contentEl.empty();
	}
}

/** Registers only the spike view and command on an explicitly chosen host. */
export function registerG04VanillaSpike(plugin: Plugin): void {
	plugin.registerView(
		G04_SPIKE_VIEW_TYPE,
		(leaf: WorkspaceLeaf) => new G04VanillaItemView(leaf),
	);

	plugin.addCommand({
		id: G04_SPIKE_COMMAND_ID,
		name: "Open G-04 Vanilla UI Spike",
		callback: async () => {
			const leaf = plugin.app.workspace.getRightLeaf(false);
			if (!leaf) return;

			await leaf.setViewState({ type: G04_SPIKE_VIEW_TYPE, active: true });
			plugin.app.workspace.revealLeaf(leaf);
		},
	});
}

/**
 * Optional disposable host for a manual Obsidian runtime trial.
 * It is not the plugin's production entry point.
 */
export class G04SpikeHostPlugin extends Plugin {
	override onload(): void {
		registerG04VanillaSpike(this);
	}
}
