import { ItemView, WorkspaceLeaf } from "obsidian";
import type { ActionDispatcher } from "../../../features/actions/dispatcher";
import type { ActionContext, ActionFeedback } from "../../../features/actions/types";
import type { MemoryCatalogRepository } from "../../../features/catalogs/memory-catalog-repository";
import type { EditorSession } from "../../../features/editors/editor-session";
import type { NavigationController } from "../../../features/navigation/navigation-controller";
import type { NavigationState } from "../../../features/navigation/types";
import type { SelectionModel } from "../../../features/selection/selection-model";
import {
	createButton,
	createCard,
	createInlineMessage,
	createTextInput,
} from "../../../features/shared-ui/components";
import { UI_ROOT_CLASS } from "../../../features/shared-ui/tokens";
import { getActionVisualMetadata } from "../../../features/actions/action-visual-metadata";
import { semanticClassIds } from "../../../core/semantic-classes/ids";

export const ESDS_VIEW_TYPE = "esds-main-view";

export interface EsdsViewServices {
	readonly navigation: NavigationController;
	readonly catalogs: MemoryCatalogRepository;
	readonly actions: ActionDispatcher;
	readonly editors: EditorSession;
	readonly selection: SelectionModel;
	readonly getActionContext: (input?: Readonly<Record<string, unknown>>) => ActionContext;
}

/**
 * Single plugin-owned ItemView host for Stage 6 navigation surfaces.
 */
export class EsdsMainView extends ItemView {
	private readonly services: EsdsViewServices;
	private rootEl: HTMLElement | null = null;
	private unsubscribe: (() => void) | null = null;
	private feedback: ActionFeedback | null = null;
	private lastSearchFocusRevision = 0;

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

	override async onOpen(): Promise<void> {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		this.rootEl = container.createDiv({ cls: UI_ROOT_CLASS });
		this.rootEl.setAttribute("data-esds-ui", "true");
		// CSS is loaded from plugin styles.css (Obsidian-managed); scoped under .esds-ui.
		this.unsubscribe = this.services.navigation.subscribe(() => {
			this.render();
		});
		this.render();
	}

	override async onClose(): Promise<void> {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.rootEl = null;
	}

	// prettier-ignore
	private render(): void {
		const root = this.rootEl;
		if (!root) return;
		const activeElement = document.activeElement;
		const activeId =
			activeElement instanceof HTMLElement && root.contains(activeElement) ? activeElement.id : "";
		const selectionStart =
			activeElement instanceof HTMLInputElement ? activeElement.selectionStart : null;
		const selectionEnd =
			activeElement instanceof HTMLInputElement ? activeElement.selectionEnd : null;
		root.empty();
		const state = this.services.navigation.getState();
		const shell = root.createDiv({ cls: "esds-ui-responsive-grid" });
		this.renderChrome(shell, state);
		if (this.feedback) {
			const feedbackProps = {
				message: this.feedback.message,
				tone: this.feedback.tone,
				...(this.feedback.urgent !== undefined ? { urgent: this.feedback.urgent } : {}),
			};
			shell.appendChild(createInlineMessage(document, feedbackProps));
		}
		switch (state.destination) {
			case "library-home":
				this.renderHome(shell);
				break;
			case "palette-library":
			case "background-library":
			case "favorites":
			case "recents":
			case "search-results":
				this.renderCatalog(shell, state);
				break;
			case "palette-editor":
			case "background-editor":
				this.renderEditor(shell, state);
				break;
			case "details-preview":
				this.renderDetails(shell, state);
				break;
			case "category":
				this.renderCategories(shell, state);
				break;
			case "selection-mode":
				this.renderSelectionMode(shell, state);
				break;
			case "settings-help":
				shell.appendChild(
					createCard(document, {
						title: "Settings / Help",
						description: "Stage 6 session help — preferences persistence is Stage 7.",
					}),
				);
				break;
			default:
				shell.appendChild(
					createCard(document, {
						title: state.destination,
						description: "Registered Stage 6 destination.",
					}),
				);
		}
		if (activeId) {
			const nextActive = root.querySelector<HTMLElement>(`#${activeId}`);
			nextActive?.focus();
			if (
				nextActive instanceof HTMLInputElement &&
				selectionStart !== null &&
				selectionEnd !== null
			) {
				nextActive.setSelectionRange(selectionStart, selectionEnd);
			}
		}
	}

	private renderChrome(parent: HTMLElement, state: NavigationState): void {
		const bar = parent.createDiv({ cls: "esds-ui-field" });
		bar.appendChild(
			createButton(document, this, {
				label: "Back",
				accessibleName: "Navigate back",
				onActivate: () => {
					const draft = this.services.editors.getDraft();
					const dirty = Boolean(draft?.dirty);
					if (
						(state.destination === "palette-editor" ||
							state.destination === "background-editor") &&
						dirty
					) {
						const outcome = this.services.navigation.requestExitEditor(true);
						this.feedback = {
							tone: "warning",
							message:
								outcome === "stayed"
									? "Draft is dirty — stay (safe default). Discard to leave."
									: "Left editor",
						};
						this.render();
						return;
					}
					const ok = this.services.navigation.goBack();
					this.feedback = {
						tone: ok ? "neutral" : "warning",
						message: ok ? "Back" : "No return destination",
					};
					this.render();
				},
			}),
		);
		bar.appendChild(
			createButton(document, this, {
				label: "Home",
				iconKey: getActionVisualMetadata("action.library.open.palette")?.iconKey ?? "home",
				onActivate: () => {
					this.services.navigation.navigate("library-home", { libraryKind: null });
					this.render();
				},
			}),
		);
		const title = parent.createEl("h2", { cls: "esds-ui-card-title" });
		title.textContent = `2ESDS · ${state.destination}`;
	}

	private renderHome(parent: HTMLElement): void {
		parent.appendChild(
			createCard(document, {
				title: "Library Home",
				description: "Open Palette and Background libraries separately.",
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Palette Library",
				onActivate: () => {
					void this.run("action.library.open.palette");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Background Library",
				onActivate: () => {
					void this.run("action.library.open.background");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Import ESDS ZIP",
				onActivate: () => {
					void this.run("action.import.palette");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Export ESDS ZIP",
				onActivate: () => {
					void this.run("action.library.export");
				},
			}),
		);
	}

	// prettier-ignore
	private renderCatalog(parent: HTMLElement, state: NavigationState): void {
		const kind = state.libraryKind ?? "palette";
		const favoritesOnly = state.destination === "favorites" || state.filterFavoritesOnly;
		const recentsOnly = state.destination === "recents" || state.filterRecentsOnly;
		const page = this.services.catalogs.query({
			libraryKind: kind,
			queryText: state.queryText,
			categoryId: state.categoryId,
			sortKey: state.sortKey,
			pageIndex: state.pageIndex,
			pageSize: 12,
			favoritesOnly,
			recentsOnly,
		});
		const search = createTextInput(document, this, {
			id: `esds-search-${kind}`,
			label: "Search",
			value: state.queryText,
			onValueChange: (value) => {
				void this.run("action.search.query", { queryText: value });
			},
		});
		parent.appendChild(search.root);
		if (state.searchFocusRevision !== this.lastSearchFocusRevision) {
			this.lastSearchFocusRevision = state.searchFocusRevision;
			search.input.focus();
		}
		parent.appendChild(
			createCard(document, {
				title: kind === "palette" ? "Palette Library" : "Background Library",
				description: `${page.totalCount} items · page ${page.pageIndex + 1}/${Math.max(page.pageCount, 1)} · ${page.status} · ${state.layout}/${state.density} · sort=${state.sortKey}`,
			}),
		);
		if (page.status === "empty") {
			parent.appendChild(
				createInlineMessage(document, {
					message: "No items match this query.",
					tone: "neutral",
				}),
			);
		}
		parent.appendChild(
			createButton(document, this, {
				label: "Select all in query",
				onActivate: () => {
					void this.run("action.selection.select-all-results");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Clear selection",
				onActivate: () => {
					void this.run("action.selection.clear");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Previous page",
				disabled: state.pageIndex <= 0,
				onActivate: () => {
					this.services.navigation.setPageIndex(state.pageIndex - 1);
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Next page",
				disabled: (state.pageIndex + 1) * 12 >= page.totalCount,
				onActivate: () => {
					this.services.navigation.setPageIndex(state.pageIndex + 1);
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: kind === "palette" ? "New Palette" : "New Background",
				onActivate: () => {
					void this.run(
						kind === "palette" ? "action.object.create" : "action.object.create",
					);
				},
			}),
		);
		const selected = this.services.selection.count();
		parent.appendChild(
			createInlineMessage(document, {
				message: `Selected: ${selected} (query snapshot, not DOM count)`,
				tone: "neutral",
			}),
		);
		for (const item of page.items) {
			const selectedMark = this.services.selection.isSelected(item.ref) ? "✓ " : "";
			const meta = state.showMetadata
				? `${item.categoryId}${item.favorite ? " · ★" : ""}`
				: item.favorite
					? "★"
					: "";
			const card = createCard(document, {
				title: `${selectedMark}${item.name}`,
				description: meta,
			});
			card.tabIndex = 0;
			card.addEventListener("click", () => {
				if (state.destination === "selection-mode") {
					this.services.selection.toggle(item.ref, {
						queryText: state.queryText,
						queryRevision: page.queryRevision,
						categoryId: state.categoryId,
					});
					this.render();
					return;
				}
				this.services.catalogs.markOpened(item.ref.libraryKind, item.ref.id);
				this.services.navigation.navigate("details-preview", {
					libraryKind: item.ref.libraryKind,
					retainReturn: true,
					focusedItemId: item.ref.id,
				});
			});
			parent.appendChild(card);
		}
	}

	private renderEditor(parent: HTMLElement, state: NavigationState): void {
		const kind = state.destination === "background-editor" ? "background" : "palette";
		let draft = this.services.editors.getDraft();
		if (!draft || draft.kind !== kind) {
			draft = this.services.editors.open(kind, `${kind}-draft`);
		}
		parent.appendChild(
			createCard(document, {
				title: kind === "palette" ? "Palette Editor" : "Background Editor",
				description: `status=${draft.status} · dirty=${draft.dirty} · issues=${draft.issues.length} · no Stage 7 write`,
			}),
		);
		if (draft.status === "conflict") {
			parent.appendChild(
				createInlineMessage(document, {
					message: "Revision conflict — store advanced past baseRevision (fixture).",
					tone: "danger",
					urgent: true,
				}),
			);
		}
		const nameField = createTextInput(document, this, {
			id: `esds-editor-name-${kind}`,
			label: "Name",
			value: draft.name,
			...(draft.fieldErrors.name ? { error: draft.fieldErrors.name } : {}),
			onValueChange: (value) => {
				this.services.editors.updateName(value);
				this.render();
			},
		});
		parent.appendChild(nameField.root);
		const notesField = createTextInput(document, this, {
			id: `esds-editor-notes-${kind}`,
			label: "Notes",
			value: draft.notes,
			...(draft.fieldErrors.notes ? { error: draft.fieldErrors.notes } : {}),
			onValueChange: (value) => {
				this.services.editors.updateNotes(value);
				this.render();
			},
		});
		parent.appendChild(notesField.root);
		if (kind === "palette") {
			parent.appendChild(
				createCard(document, {
					title: "Semantic roles (30)",
					description: "Approved IDs only — no invent/rename.",
				}),
			);
			for (const role of semanticClassIds) {
				const roleField = createTextInput(document, this, {
					id: `esds-role-${role}`,
					label: role,
					value: draft.roleColors[role]?.color ?? "",
					...(draft.fieldErrors[`role.${role}.color`]
						? { error: draft.fieldErrors[`role.${role}.color`] }
						: {}),
					onValueChange: (value) => {
						this.services.editors.setRoleColor(role, value);
						this.render();
					},
				});
				parent.appendChild(roleField.root);
			}
		} else {
			const baseField = createTextInput(document, this, {
				id: "esds-bg-base",
				label: "Base color",
				value: draft.baseColor,
				...(draft.fieldErrors.baseColor ? { error: draft.fieldErrors.baseColor } : {}),
				onValueChange: (value) => {
					this.services.editors.updateBaseColor(value);
					this.render();
				},
			});
			parent.appendChild(baseField.root);
			parent.appendChild(
				createCard(document, {
					title: "Layers",
					description: draft.layers
						.map((layer) => `${layer.id}:${layer.effectType}@${layer.opacity}`)
						.join(" · "),
				}),
			);
		}
		parent.appendChild(
			createButton(document, this, {
				label: "Preview apply (session)",
				disabled: draft.errors.length > 0 || draft.status === "conflict",
				onActivate: () => {
					void this.run(
						kind === "palette" ? "action.palette.apply" : "action.background.apply",
					);
				},
			}),
		);
	}

	// prettier-ignore
	private async run(
		id: Parameters<ActionDispatcher["dispatch"]>[0],
		input?: Readonly<Record<string, unknown>>,
	): Promise<void> {
		this.feedback = await this.services.actions.dispatch(id, this.services.getActionContext(input));
		this.render();
	}

	private renderDetails(parent: HTMLElement, state: NavigationState): void {
		const kind = state.libraryKind;
		const id = state.focusedItemId;
		if (!kind || !id) {
			parent.appendChild(
				createCard(document, {
					title: "Details / Preview",
					description: "No focused object — open an item from a library.",
				}),
			);
			return;
		}
		const item = this.services.catalogs.getById(kind, id);
		if (!item) {
			parent.appendChild(
				createCard(document, {
					title: "Details / Preview",
					description: "Object not found in session catalog.",
				}),
			);
			return;
		}
		parent.appendChild(
			createCard(document, {
				title: item.name,
				description: `${kind} · ${item.categoryId}${item.favorite ? " · ★" : ""} · id ${item.ref.id}`,
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Edit",
				onActivate: () => {
					void this.run("action.object.edit");
				},
			}),
		);
	}

	private renderCategories(parent: HTMLElement, state: NavigationState): void {
		const kind = state.libraryKind ?? "palette";
		const categories = this.services.catalogs.listCategories(kind);
		parent.appendChild(
			createCard(document, {
				title: `${kind} categories`,
				description: `${categories.length} categories (session)`,
			}),
		);
		for (const categoryId of categories) {
			const card = createCard(document, {
				title: categoryId,
				description: kind,
			});
			card.tabIndex = 0;
			card.addEventListener("click", () => {
				this.services.navigation.navigate(
					kind === "palette" ? "palette-library" : "background-library",
					{ libraryKind: kind, categoryId, retainReturn: true },
				);
			});
			parent.appendChild(card);
		}
	}

	private renderSelectionMode(parent: HTMLElement, state: NavigationState): void {
		const count = this.services.selection.count();
		parent.appendChild(
			createCard(document, {
				title: "Selection mode",
				description: `${count} selected · query snapshot (not DOM count)`,
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Select all in query",
				onActivate: () => {
					void this.run("action.selection.select-all-results");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Invert",
				onActivate: () => {
					void this.run("action.selection.invert");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Clear",
				onActivate: () => {
					void this.run("action.selection.clear");
				},
			}),
		);
		parent.appendChild(
			createButton(document, this, {
				label: "Exit selection",
				onActivate: () => {
					void this.run("action.selection.exit");
				},
			}),
		);
		if (state.libraryKind) {
			this.renderCatalog(parent, state);
		}
	}
}
