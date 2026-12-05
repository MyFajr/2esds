import { Modal, Setting, type App } from "obsidian";
import type {
	ImportConflictAction,
	ImportConflictResolutions,
} from "../../../features/persistence/library-repository";
import type { ImportConflict } from "../../../features/persistence/package-import";

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const CONFLICTS_PER_PAGE = 25;

export interface PackageFileIO {
	pickZipFile(): Promise<Uint8Array | null>;
	saveZipFile(bytes: Uint8Array, filename: string): Promise<void>;
	chooseImportMode(): Promise<"merge" | "replace" | null>;
	reviewConflicts(
		conflicts: readonly ImportConflict[],
	): Promise<ImportConflictResolutions | null>;
}

class ImportModeModal extends Modal {
	private settled = false;

	constructor(
		app: App,
		private readonly resolveChoice: (mode: "merge" | "replace" | null) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Import ESDS library" });
		this.contentEl.createEl("p", {
			text: "Choose how this ZIP should be applied. Merge keeps unrelated records; Replace removes records not present in the package.",
		});
		new Setting(this.contentEl).addButton((button) =>
			button
				.setButtonText("Merge and review conflicts")
				.setCta()
				.onClick(() => this.finish("merge")),
		);
		new Setting(this.contentEl).addButton((button) =>
			button
				.setButtonText("Replace entire library")
				.setWarning()
				.onClick(() => this.finish("replace")),
		);
		new Setting(this.contentEl).addButton((button) =>
			button.setButtonText("Cancel").onClick(() => this.finish(null)),
		);
	}

	onClose(): void {
		this.contentEl.empty();
		this.finish(null);
	}

	private finish(mode: "merge" | "replace" | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveChoice(mode);
		this.close();
	}
}

class ImportConflictModal extends Modal {
	private readonly choices = new Map<string, ImportConflictAction>();
	private page = 0;
	private settled = false;

	constructor(
		app: App,
		private readonly conflicts: readonly ImportConflict[],
		private readonly resolveChoices: (value: ImportConflictResolutions | null) => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.render();
	}

	onClose(): void {
		this.contentEl.empty();
		this.finish(null);
	}

	private render(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Resolve import conflicts" });
		const pageCount = Math.max(1, Math.ceil(this.conflicts.length / CONFLICTS_PER_PAGE));
		this.contentEl.createEl("p", {
			text: `${this.conflicts.length} conflicting records · page ${this.page + 1} of ${pageCount}`,
		});
		const start = this.page * CONFLICTS_PER_PAGE;
		for (const conflict of this.conflicts.slice(start, start + CONFLICTS_PER_PAGE)) {
			new Setting(this.contentEl)
				.setName(`${conflict.kind}: ${conflict.incomingName}`)
				.setDesc(`Existing: ${conflict.existingName}`)
				.addDropdown((dropdown) =>
					dropdown
						.addOptions({
							skip: "Keep existing",
							replace: "Replace existing",
							duplicate: "Import as copy",
						})
						.setValue(this.choices.get(conflict.key) ?? "skip")
						.onChange((value) => {
							this.choices.set(conflict.key, value as ImportConflictAction);
						}),
				);
		}
		const navigation = new Setting(this.contentEl);
		if (this.page > 0) {
			navigation.addButton((button) =>
				button.setButtonText("Previous").onClick(() => {
					this.page -= 1;
					this.render();
				}),
			);
		}
		if (this.page + 1 < pageCount) {
			navigation.addButton((button) =>
				button.setButtonText("Next").onClick(() => {
					this.page += 1;
					this.render();
				}),
			);
		}
		new Setting(this.contentEl)
			.setDesc("Unchanged choices default to Keep existing.")
			.addButton((button) =>
				button
					.setButtonText("Apply import")
					.setCta()
					.onClick(() => this.finish(Object.fromEntries(this.choices))),
			)
			.addButton((button) =>
				button.setButtonText("Cancel").onClick(() => this.finish(null)),
			);
	}

	private finish(value: ImportConflictResolutions | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveChoices(value);
		this.close();
	}
}

/** Browser-backed file handoff supported by Obsidian Desktop and Android WebViews. */
export class ObsidianPackageFileIO implements PackageFileIO {
	constructor(
		private readonly app: App,
		private readonly doc: Document,
	) {}

	pickZipFile(): Promise<Uint8Array | null> {
		const view = this.doc.defaultView;
		if (!view) return Promise.reject(new Error("Obsidian document window is unavailable"));
		return new Promise((resolve, reject) => {
			const input = this.doc.createEl("input");
			input.type = "file";
			input.accept = ".zip,application/zip";
			input.style.display = "none";
			let settled = false;
			const cleanup = () => {
				input.removeEventListener("change", onChange);
				input.removeEventListener("cancel", onCancel);
				input.remove();
			};
			const finish = (value: Uint8Array | null, error?: Error) => {
				if (settled) return;
				settled = true;
				cleanup();
				if (error) reject(error);
				else resolve(value);
			};
			const onCancel = () => finish(null);
			const onChange = async () => {
				const file = input.files?.[0];
				if (!file) {
					finish(null);
					return;
				}
				if (file.size > MAX_IMPORT_BYTES) {
					finish(null, new Error("ZIP exceeds the 50 MiB import limit"));
					return;
				}
				if (!file.name.toLowerCase().endsWith(".zip")) {
					finish(null, new Error("Choose an ESDS .zip package"));
					return;
				}
				try {
					finish(new Uint8Array(await file.arrayBuffer()));
				} catch (error) {
					finish(
						null,
						error instanceof Error ? error : new Error("Could not read the selected ZIP"),
					);
				}
			};
			input.addEventListener("change", onChange);
			input.addEventListener("cancel", onCancel);
			this.doc.body.appendChild(input);
			input.click();
		});
	}

	async saveZipFile(bytes: Uint8Array, filename: string): Promise<void> {
		const view = this.doc.defaultView;
		if (!view) throw new Error("Obsidian document window is unavailable");
		const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
			type: "application/zip",
		});
		const url = view.URL.createObjectURL(blob);
		const anchor = this.doc.createEl("a");
		anchor.href = url;
		anchor.download = filename;
		anchor.style.display = "none";
		this.doc.body.appendChild(anchor);
		try {
			anchor.click();
		} finally {
			anchor.remove();
			view.setTimeout(() => view.URL.revokeObjectURL(url), 30_000);
		}
	}

	chooseImportMode(): Promise<"merge" | "replace" | null> {
		return new Promise((resolve) => {
			new ImportModeModal(this.app, resolve).open();
		});
	}

	reviewConflicts(
		conflicts: readonly ImportConflict[],
	): Promise<ImportConflictResolutions | null> {
		if (conflicts.length === 0) return Promise.resolve({});
		return new Promise((resolve) => {
			new ImportConflictModal(this.app, conflicts, resolve).open();
		});
	}
}
