import { ItemView, WorkspaceLeaf, setIcon } from "obsidian";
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
	private renderer: MainViewRenderer | null = null;
	private rootEl: HTMLElement | null = null;
	private unsubscribe: (() => void) | null = null;

	constructor(leaf: WorkspaceLeaf, services: EsdsViewServices) {
		super(leaf);
		this.services = services;
	}

	getViewType(): string {
		return ESDS_VIEW_TYPE;
	}

	getDisplayText(): string {
		return "2ESDS";
	}

	/** Platform-only icon bridge injected through the generic UI lifecycle owner. */
	renderIcon(element: HTMLElement, iconKey: string): void {
		setIcon(element, iconKey);
	}

	override async onOpen(): Promise<void> {
		if (!this.renderer) {
			this.renderer = new MainViewRenderer(this.contentEl.ownerDocument, this, this.services);
		}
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
		if (!this.rootEl || !this.renderer) return;
		this.renderer.render(this.rootEl);
	}
}
