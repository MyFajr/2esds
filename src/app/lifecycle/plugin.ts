/**
 * 2ESDS plugin entry — Stage 4 rendering + Stage 6 shell + Stage 7 library foundation.
 */

import { Notice, Plugin, WorkspaceLeaf } from "obsidian";
import { ActionDispatcher } from "../../features/actions/dispatcher";
import type { ActionContext } from "../../features/actions/types";
import {
	createDemoCatalogSeed,
	MemoryCatalogRepository,
} from "../../features/catalogs/memory-catalog-repository";
import { EditorSession } from "../../features/editors/editor-session";
import { NavigationController } from "../../features/navigation/navigation-controller";
import { registerNavigationActions } from "../../features/navigation/register-actions";
import { ObsidianPackageFileIO } from "../../platform/obsidian/persistence/package-file-io";
import { MemoryLibraryRepository } from "../../features/persistence/library-repository";
import {
	loadLibraryFromPluginData,
	saveLibraryToPluginData,
} from "../../features/persistence/plugin-data-adapter";
import { LibrarySession } from "../../features/persistence/library-session";
import { ActivityLog } from "../../features/persistence/activity-log";
import { OperationJournal } from "../../features/persistence/operation-journal";
import { recoverInterruptedImport } from "../../features/persistence/startup-recovery";
import { SelectionModel } from "../../features/selection/selection-model";
import { StylingController } from "../../features/styling/styling-controller";
import type { StyleSession } from "../../core/visualization/apply";
import { registerLivePreviewLeafHandler } from "../../platform/obsidian/live-preview/live-preview-adapter";
import {
	clearAllEsdsRoots,
	registerReadingViewProcessor,
} from "../../platform/obsidian/reading-view/reading-view-adapter";
import {
	ESDS_VIEW_TYPE,
	EsdsMainView,
	type EsdsViewServices,
} from "../../platform/obsidian/view/esds-main-view";

export class ESDSPlugin extends Plugin {
	private controller: StylingController | null = null;
	private navigation: NavigationController | null = null;
	private catalogs: MemoryCatalogRepository | null = null;
	private library: MemoryLibraryRepository | null = null;
	private librarySession: LibrarySession | null = null;
	private libraryLoadOk = true;
	private activityLog: ActivityLog | null = null;
	private journal: OperationJournal | null = null;
	private actions: ActionDispatcher | null = null;
	private editors: EditorSession | null = null;
	private selection: SelectionModel | null = null;

	override async onload(): Promise<void> {
		this.controller = new StylingController({
			capabilities: {
				kind: "reading-view",
				effectProviders: ["esds.core"],
				maxBackgroundLayers: 8,
				cssVariables: true,
			},
		});

		this.navigation = new NavigationController();
		this.catalogs = new MemoryCatalogRepository(createDemoCatalogSeed());
		this.library = new MemoryLibraryRepository();
		const loaded = await loadLibraryFromPluginData(this, this.library);
		this.libraryLoadOk = loaded.ok;
		if (!loaded.ok) {
			new Notice(
				`2ESDS library could not be loaded: ${loaded.message}. Stage 7 actions are disabled to protect existing data.`,
			);
		}
		this.activityLog = new ActivityLog();
		this.journal = new OperationJournal();
		let recoveryPoint = loaded.recoveryPoint;
		if (loaded.ok && loaded.journalEntries.length > 0) {
			this.journal.hydrate(loaded.journalEntries);
			const recovery = recoverInterruptedImport(this.library, this.journal, recoveryPoint);
			if (recovery.status === "recovered") {
				const saved = await saveLibraryToPluginData(
					this,
					this.library,
					loaded.lastBackup,
					this.journal.list(),
					null,
				);
				if (saved.ok) {
					recoveryPoint = null;
					new Notice("2ESDS recovered an interrupted import and restored the pre-import library.");
				} else {
					this.libraryLoadOk = false;
					new Notice(
						`2ESDS restored the pre-import library in memory, but could not persist recovery: ${saved.message}. Stage 7 actions are disabled until storage is safe.`,
					);
				}
			} else if (recovery.status === "blocked") {
				this.libraryLoadOk = false;
				new Notice(
					`2ESDS could not safely recover an interrupted import [${recovery.code}]: ${recovery.message}. Stage 7 actions are disabled to protect existing data.`,
				);
			} else {
				this.journal.failIncomplete("recovered-after-restart");
			}
		}
		this.librarySession = new LibrarySession(this.library, this.catalogs, this, this.journal);
		if (loaded.ok && loaded.lastBackup) {
			this.librarySession.setLastBackup(loaded.lastBackup);
		}
		if (loaded.ok && recoveryPoint) {
			this.librarySession.setRecoveryPoint(recoveryPoint);
		}
		this.librarySession.syncCatalogFromLibrary();
		this.actions = new ActionDispatcher();
		this.editors = new EditorSession();
		this.selection = new SelectionModel();
		registerNavigationActions(
			this.actions,
			this.navigation,
			this.catalogs,
			this.selection,
			this.editors,
			this.library,
			this.librarySession,
			this.activityLog,
			this.journal,
			new ObsidianPackageFileIO(this.app, document),
		);

		const services: EsdsViewServices = {
			navigation: this.navigation,
			catalogs: this.catalogs,
			actions: this.actions,
			editors: this.editors,
			selection: this.selection,
			getActionContext: () => this.buildActionContext(),
		};

		this.registerView(ESDS_VIEW_TYPE, (leaf) => new EsdsMainView(leaf, services));
		this.addCommand({
			id: "esds-open-main",
			name: "Open library shell",
			callback: () => {
				void this.activateMainView();
			},
		});

		const getSession = (): StyleSession | null => this.controller?.getState().session ?? null;
		registerReadingViewProcessor(this, getSession);
		registerLivePreviewLeafHandler(this, getSession);
	}

	override onunload(): void {
		try {
			clearAllEsdsRoots(document);
		} catch {
			// document may be unavailable in some test hosts
		}
		if (this.libraryLoadOk && this.librarySession) {
			void this.librarySession.persist();
		}
		this.controller?.deactivate();
		this.controller = null;
		this.navigation = null;
		this.catalogs = null;
		this.library = null;
		this.librarySession = null;
		this.activityLog = null;
		this.journal = null;
		this.actions = null;
		this.editors = null;
		this.selection = null;
	}

	getStylingController(): StylingController | null {
		return this.controller;
	}

	getLibraryRepository(): MemoryLibraryRepository | null {
		return this.library;
	}

	private buildActionContext(): ActionContext {
		const snap = this.selection?.getSnapshot();
		return {
			hasPaletteSelection:
				snap?.libraryKind === "palette" && (snap?.explicitIds.size ?? 0) > 0,
			hasBackgroundSelection:
				snap?.libraryKind === "background" && (snap?.explicitIds.size ?? 0) > 0,
			canApplyPreview: Boolean(
				this.editors?.getDraft() && (this.editors?.getDraft()?.errors.length ?? 1) === 0,
			),
			stageCeiling: this.libraryLoadOk ? 7 : 6,
		};
	}

	private async activateMainView(): Promise<void> {
		const { workspace } = this.app;
		const existing = workspace.getLeavesOfType(ESDS_VIEW_TYPE);
		const first = existing[0];
		if (first) {
			await first.setViewState({ type: ESDS_VIEW_TYPE, active: true });
			workspace.setActiveLeaf(first, { focus: true });
			return;
		}
		const leaf: WorkspaceLeaf = workspace.getRightLeaf(false) ?? workspace.getLeaf(true);
		await leaf.setViewState({ type: ESDS_VIEW_TYPE, active: true });
		workspace.setActiveLeaf(leaf, { focus: true });
	}
}
