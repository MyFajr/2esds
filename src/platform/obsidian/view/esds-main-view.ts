import { ItemView, WorkspaceLeaf } from "obsidian";
import {
	MainViewRenderer,
	type MainViewRendererServices,
} from "../../../features/navigation/main-view-renderer";
import { UI_ROOT_CLASS } from "../../../features/shared-ui/tokens";

export const ESDS_VIEW_TYPE = "esds-main-view";

export type EsdsViewServices = MainViewRendererServices;

/**
 * Single plugin-owned ItemView host for Stage 6 navigation surfaces.
 * All rendering lives in the framework-free MainViewRenderer.
 */
export class EsdsMainView extends ItemView {
	private readonly services: EsdsViewServices;
	private readonly renderer: MainViewRenderer;
	private rootEl: HTMLElement | null = null;
	private unsubscribe: (() => void) | null = null;

	constructor(leaf: WorkspaceLeaf, services: EsdsViewServices) {
		super(leaf);
		this.services = services;
		this.renderer = new MainViewRenderer(document, this, services);
	}

	getViewType(): string {
		return ESDS_VIEW_TYPE;
	}

	getDisplayText(): string {
		return "2ESDS";
	}

	override async onOpen(): Promise<void> {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		this.rootEl = container.createDiv({ cls: UI_ROOT_CLASS });
		this.rootEl.setAttribute("data-esds-ui", "true");
		// CSS is loaded from plugin styles.css (Obsidian-managed); scoped under .esds-ui.
		this.unsubscribe = this.services.navigation.subscribe(() => {
			this.renderView();
		});
		this.renderView();
	}

	override async onClose(): Promise<void> {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.rootEl = null;
	}

	private renderView(): void {
		if (!this.rootEl) return;
		this.renderer.render(this.rootEl);
	}
}
