import {
	Modal,
	Setting,
	requireApiVersion,
	type App,
	type ButtonComponent,
	type Component,
} from "obsidian";
import type {
	ImportConflictAction,
	ImportConflictResolutions,
} from "../../../features/persistence/library-repository";
import type { ImportConflict } from "../../../features/persistence/package-import";
import { importRecordKey } from "../../../features/persistence/package-import";
import type { CategoryRecord, LibraryRecord } from "../../../features/persistence/types";
import type { ParsedZipPackage } from "../../../features/persistence/zip-container";
import { openNestedLibraryZip } from "../../../features/persistence/zip-container";
import type {
	ExportSelection,
	ImportReport,
	ImportSelection,
	PackageFileIO,
} from "../../../features/persistence/package-file-io";

const MAX_IMPORT_BYTES = 50 * 1024 * 1024;
const CONFLICTS_PER_PAGE = 25;

class NestedZipBrowserModal extends Modal {
	private readonly stack: { path: string; archive: ParsedZipPackage }[];
	private settled = false;
	private opening = false;
	private errorMessage: string | null = null;

	constructor(
		app: App,
		root: ParsedZipPackage,
		private readonly resolveArchive: (archive: ParsedZipPackage | null) => void,
	) {
		super(app);
		this.stack = [{ path: "Root archive", archive: root }];
	}

	override onOpen(): void {
		this.render();
	}

	override onClose(): void {
		this.contentEl.empty();
		this.finish(null);
	}

	private render(): void {
		this.contentEl.empty();
		const current = this.stack[this.stack.length - 1];
		if (!current) {
			this.finish(null);
			return;
		}
		this.contentEl.createEl("h2", { text: "Inspect nested ZIP archives" });
		this.contentEl.createEl("p", {
			text: `Path: ${this.stack.map((item) => item.path).join(" / ")} · depth ${current.archive.depth} of 3 · ${current.archive.nestedArchives.length} nested ZIPs`,
		});
		if (this.errorMessage) {
			this.contentEl.createEl("p", { text: this.errorMessage });
		}
		for (const diagnostic of current.archive.diagnostics) {
			new Setting(this.contentEl)
				.setName(diagnostic.path || "Archive entry")
				.setDesc(`[${diagnostic.code}] ${diagnostic.message}`);
		}
		if (current.archive.nestedArchives.length === 0) {
			this.contentEl.createEl("p", { text: "No nested ZIP archives at this level." });
		}
		for (const nested of current.archive.nestedArchives) {
			new Setting(this.contentEl)
				.setName(nested.path)
				.setDesc("Open this nested archive")
				.addButton((button) =>
					button
						.setButtonText("Open")
						.setDisabled(this.opening)
						.onClick(() => {
							this.opening = true;
							this.errorMessage = null;
							this.render();
							void openNestedLibraryZip(current.archive, nested.path)
								.then((opened) => {
									if (this.settled) return;
									this.opening = false;
									if (!opened.ok) {
										this.errorMessage = `[${opened.code}] ${opened.message}`;
									} else {
										this.stack.push({ path: nested.path, archive: opened });
									}
									this.render();
								})
								.catch((error: unknown) => {
									if (this.settled) return;
									this.opening = false;
									this.errorMessage =
										error instanceof Error
											? `Could not open nested archive: ${error.message}`
											: "Could not open nested archive.";
									this.render();
								});
						}),
				);
		}
		const navigation = new Setting(this.contentEl);
		if (this.stack.length > 1) {
			navigation.addButton((button) =>
				button.setButtonText("Back").onClick(() => {
					this.stack.pop();
					this.errorMessage = null;
					this.render();
				}),
			);
		}
		navigation
			.addButton((button) =>
				button
					.setButtonText("Use this archive")
					.setCta()
					.setDisabled(this.opening)
					.onClick(() => this.finish(current.archive)),
			)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.finish(null)));
	}

	private finish(archive: ParsedZipPackage | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveArchive(archive);
		this.close();
	}
}

class ImportModeModal extends Modal {
	private settled = false;

	constructor(
		app: App,
		private readonly resolveChoice: (mode: "merge" | "replace" | null) => void,
	) {
		super(app);
	}

	override onOpen(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Import library" });
		this.contentEl.createEl("p", {
			text: "Choose how this zip should be applied. Merge keeps unrelated records; replace removes records not present in the package.",
		});
		new Setting(this.contentEl).addButton((button) =>
			button
				.setButtonText("Merge and review conflicts")
				.setCta()
				.onClick(() => this.finish("merge")),
		);
		new Setting(this.contentEl).addButton((button) =>
			applyDestructiveStyle(button.setButtonText("Replace entire library")).onClick(() =>
				this.finish("replace"),
			),
		);
		new Setting(this.contentEl).addButton((button) =>
			button.setButtonText("Cancel").onClick(() => this.finish(null)),
		);
	}

	override onClose(): void {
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

class ImportSelectionModal extends Modal {
	private readonly selected = new Set<string>();
	private readonly destinations = new Map<string, string | null>();
	private page = 0;
	private settled = false;

	constructor(
		app: App,
		private readonly records: readonly LibraryRecord[],
		private readonly categories: readonly CategoryRecord[],
		private readonly resolveSelection: (value: ImportSelection | null) => void,
	) {
		super(app);
		for (const record of records) this.selected.add(importRecordKey(record));
	}

	override onOpen(): void {
		this.render();
	}

	override onClose(): void {
		this.contentEl.empty();
		this.finish(null);
	}

	private render(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Choose package records" });
		const pageCount = Math.max(1, Math.ceil(this.records.length / CONFLICTS_PER_PAGE));
		this.contentEl.createEl("p", {
			text: `Select the Palette, Background and category records to import · ${this.selected.size} selected · page ${this.page + 1} of ${pageCount}`,
		});
		this.contentEl.createEl("p", {
			text: "A package category required by a selected item is included automatically. Palette and Background categories remain separate.",
		});
		const start = this.page * CONFLICTS_PER_PAGE;
		for (const record of this.records.slice(start, start + CONFLICTS_PER_PAGE)) {
			const key = importRecordKey(record);
			const setting = new Setting(this.contentEl)
				.setName(`${record.kind}: ${record.name}`)
				.addToggle((toggle) =>
					toggle.setValue(this.selected.has(key)).onChange((value) => {
						if (value) this.selected.add(key);
						else this.selected.delete(key);
					}),
				);
			if (record.kind === "palette" || record.kind === "background") {
				const options: Record<string, string> = {
					__package__: "Keep package category",
					__uncategorized__: "No category",
				};
				for (const category of this.categories) {
					if (category.ownerKind === record.kind) options[category.id] = category.name;
				}
				const current = this.destinations.has(key)
					? this.destinations.get(key) === null
						? "__uncategorized__"
						: (this.destinations.get(key) as string)
					: "__package__";
				setting.addDropdown((dropdown) =>
					dropdown
						.addOptions(options)
						.setValue(current)
						.onChange((value) => {
							this.destinations.set(
								key,
								value === "__package__"
									? "package"
									: value === "__uncategorized__"
										? null
										: value,
							);
						}),
				);
			}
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
			.addButton((button) =>
				button
					.setButtonText("Import selected")
					.setCta()
					.onClick(() =>
						this.finish({
							selectedKeys: [...this.selected],
							categoryDestinations: Object.fromEntries(this.destinations),
						}),
					),
			)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.finish(null)));
	}

	private finish(value: ImportSelection | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveSelection(value);
		this.close();
	}
}

class ExportSelectionModal extends Modal {
	private readonly selected = new Set<string>();
	private ownerKind: "palette" | "background";
	private page = 0;
	private settled = false;

	constructor(
		app: App,
		private readonly records: readonly LibraryRecord[],
		ownerKind: "palette" | "background",
		preselectedKeys: readonly string[],
		private readonly resolveSelection: (value: ExportSelection | null) => void,
	) {
		super(app);
		this.ownerKind = ownerKind;
		const eligible = this.visibleRecords();
		const initialKeys =
			preselectedKeys.length > 0
				? preselectedKeys
				: eligible.map((record) => `${record.kind}:${record.id}`);
		for (const key of initialKeys) {
			if (eligible.some((record) => `${record.kind}:${record.id}` === key)) {
				this.selected.add(key);
			}
		}
	}

	override onOpen(): void {
		this.render();
	}

	override onClose(): void {
		this.contentEl.empty();
		this.finish(null);
	}

	private visibleRecords(): readonly LibraryRecord[] {
		return this.records.filter(
			(record) =>
				record.trashedAt === null &&
				(record.kind === this.ownerKind ||
					(record.kind === "category" && record.ownerKind === this.ownerKind)),
		);
	}

	private render(): void {
		this.contentEl.empty();
		const sectionName = this.ownerKind === "palette" ? "Palette" : "Background";
		this.contentEl.createEl("h2", { text: `Export ${sectionName} section` });
		this.contentEl.createEl("p", {
			text: "Choose individual objects and categories. Categories referenced by selected objects are included automatically.",
		});
		new Setting(this.contentEl).setName("Library section").addDropdown((dropdown) =>
			dropdown
				.addOptions({ palette: "Palette", background: "Background" })
				.setValue(this.ownerKind)
				.onChange((value) => {
					this.ownerKind = value as "palette" | "background";
					this.selected.clear();
					for (const record of this.visibleRecords()) {
						this.selected.add(`${record.kind}:${record.id}`);
					}
					this.page = 0;
					this.render();
				}),
		);
		const visible = this.visibleRecords();
		const pageCount = Math.max(1, Math.ceil(visible.length / CONFLICTS_PER_PAGE));
		new Setting(this.contentEl)
			.setName(`${this.selected.size} selected · ${visible.length} available`)
			.addButton((button) =>
				button.setButtonText("Select all").onClick(() => {
					for (const record of visible) this.selected.add(`${record.kind}:${record.id}`);
					this.render();
				}),
			)
			.addButton((button) =>
				button.setButtonText("Clear").onClick(() => {
					this.selected.clear();
					this.render();
				}),
			);
		const start = this.page * CONFLICTS_PER_PAGE;
		for (const record of visible.slice(start, start + CONFLICTS_PER_PAGE)) {
			const key = `${record.kind}:${record.id}`;
			new Setting(this.contentEl)
				.setName(`${record.kind}: ${record.name}`)
				.addToggle((toggle) =>
					toggle.setValue(this.selected.has(key)).onChange((value) => {
						if (value) this.selected.add(key);
						else this.selected.delete(key);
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
			.addButton((button) =>
				button
					.setButtonText("Export selected")
					.setCta()
					.setDisabled(this.selected.size === 0)
					.onClick(() =>
						this.finish({
							ownerKind: this.ownerKind,
							selectedKeys: [...this.selected],
						}),
					),
			)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.finish(null)));
	}

	private finish(value: ExportSelection | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveSelection(value);
		this.close();
	}
}

class ImportConflictModal extends Modal {
	private readonly choices = new Map<string, ImportConflictAction>();
	private defaultChoice: ImportConflictAction = "skip";
	private page = 0;
	private settled = false;

	constructor(
		app: App,
		private readonly conflicts: readonly ImportConflict[],
		private readonly resolveChoices: (value: ImportConflictResolutions | null) => void,
	) {
		super(app);
	}

	override onOpen(): void {
		this.render();
	}

	override onClose(): void {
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
		const globalOptions: Record<string, string> = {
			skip: "Keep existing",
			duplicate: "Import as copy",
		};
		if (
			this.conflicts.every(
				(conflict) =>
					conflict.classification === "same-id-same-content" ||
					conflict.classification === "same-id-changed-content",
			)
		) {
			globalOptions.replace = "Replace after review";
		}
		new Setting(this.contentEl).setName("Apply to all conflicts").addDropdown((dropdown) =>
			dropdown
				.addOptions(globalOptions)
				.setValue(this.defaultChoice)
				.onChange((value) => {
					this.defaultChoice = value as ImportConflictAction;
					this.render();
				}),
		);
		const start = this.page * CONFLICTS_PER_PAGE;
		for (const conflict of this.conflicts.slice(start, start + CONFLICTS_PER_PAGE)) {
			const classificationLabels: Record<string, string> = {
				"same-id-same-content": "Same ID · identical content",
				"same-id-changed-content": "Same ID · content changed",
				"different-id-same-content": "Different ID · identical content",
				"same-name-different-id": "Same name · different ID",
			};
			const fieldDiffSummary = conflict.fieldDiffs
				.slice(0, 4)
				.map((diff) => `${diff.field}: ${diff.existingValue} → ${diff.incomingValue}`)
				.join("; ");
			const detail = [
				classificationLabels[conflict.classification] ?? conflict.classification,
				`Existing ID: ${conflict.existingId}`,
				fieldDiffSummary || "No content-field differences detected",
				conflict.fieldDiffs.length > 4
					? `and ${conflict.fieldDiffs.length - 4} more changed fields`
					: "",
			]
				.filter(Boolean)
				.join(" · ");
			const options: Record<string, string> = {
				skip: "Keep existing",
				duplicate: "Import as copy",
			};
			if (
				conflict.classification === "same-id-same-content" ||
				conflict.classification === "same-id-changed-content"
			) {
				options.replace = "Replace existing after review";
			}
			new Setting(this.contentEl)
				.setName(`${conflict.kind}: ${conflict.incomingName}`)
				.setDesc(`Existing: ${conflict.existingName} · ${detail}`)
				.addDropdown((dropdown) =>
					dropdown
						.addOptions(options)
						.setValue(this.choices.get(conflict.key) ?? this.defaultChoice)
						.onChange((value) => {
							const choice = value as ImportConflictAction;
							if (choice === this.defaultChoice) this.choices.delete(conflict.key);
							else this.choices.set(conflict.key, choice);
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
			.setDesc("Unchanged choices default to keep existing.")
			.addButton((button) =>
				button
					.setButtonText("Apply import")
					.setCta()
					.onClick(() =>
						this.finish(
							Object.fromEntries(
								this.conflicts.map((conflict) => [
									conflict.key,
									this.choices.get(conflict.key) ?? this.defaultChoice,
								]),
							),
						),
					),
			)
			.addButton((button) => button.setButtonText("Cancel").onClick(() => this.finish(null)));
	}

	private finish(value: ImportConflictResolutions | null): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveChoices(value);
		this.close();
	}
}

class ImportReplaceConfirmModal extends Modal {
	private settled = false;

	constructor(
		app: App,
		private readonly conflicts: readonly ImportConflict[],
		private readonly resolveConfirmation: (confirmed: boolean) => void,
	) {
		super(app);
	}

	override onOpen(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Confirm replacement" });
		this.contentEl.createEl("p", {
			text: `${this.conflicts.length} existing records will be replaced by the reviewed incoming versions.`,
		});
		for (const conflict of this.conflicts.slice(0, 10)) {
			new Setting(this.contentEl)
				.setName(`${conflict.kind}: ${conflict.existingName}`)
				.setDesc(
					conflict.fieldDiffs.length
						? `Changes: ${conflict.fieldDiffs.map((diff) => diff.field).join(", ")}`
						: "Content is identical; only the selected replacement action will be applied",
				);
		}
		if (this.conflicts.length > 10) {
			this.contentEl.createEl("p", {
				text: `And ${this.conflicts.length - 10} more replacements.`,
			});
		}
		new Setting(this.contentEl)
			.addButton((button) =>
				applyDestructiveStyle(button.setButtonText("Confirm replacement")).onClick(() =>
					this.finish(true),
				),
			)
			.addButton((button) =>
				button.setButtonText("Cancel").onClick(() => this.finish(false)),
			);
	}

	override onClose(): void {
		this.contentEl.empty();
		this.finish(false);
	}

	private finish(confirmed: boolean): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveConfirmation(confirmed);
		this.close();
	}
}

class ImportReportModal extends Modal {
	private page = 0;
	private settled = false;
	private readonly rows: { title: string; description: string }[];

	constructor(
		app: App,
		private readonly report: ImportReport,
		private readonly resolveReport: () => void,
	) {
		super(app);
		this.rows = [
			...report.failed.map((failure) => ({
				title: `${failure.kind}: ${failure.name}`,
				description: `[${failure.code}] ${failure.message}`,
			})),
			...report.diagnostics.map((diagnostic) => ({
				title: diagnostic.path || "Archive entry",
				description: `[${diagnostic.code}] ${diagnostic.message}`,
			})),
			...report.nestedArchives.map((path) => ({
				title: path,
				description: "Nested ZIP was available in the pre-import archive browser.",
			})),
		];
	}

	override onOpen(): void {
		this.render();
	}

	override onClose(): void {
		this.contentEl.empty();
		this.finish();
	}

	private render(): void {
		this.contentEl.empty();
		this.contentEl.createEl("h2", { text: "Import report" });
		this.contentEl.createEl("p", {
			text: `${this.report.imported} imported · ${this.report.skipped} kept existing · ${this.report.failed.length} failed · ${this.report.diagnostics.length} archive warnings · ${this.report.nestedArchives.length} nested ZIPs`,
		});
		if (this.rows.length === 0) {
			this.contentEl.createEl("p", { text: "No failed records or archive warnings." });
		} else {
			const pageCount = Math.ceil(this.rows.length / CONFLICTS_PER_PAGE);
			this.contentEl.createEl("p", {
				text: `Details · page ${this.page + 1} of ${pageCount}`,
			});
			const start = this.page * CONFLICTS_PER_PAGE;
			for (const row of this.rows.slice(start, start + CONFLICTS_PER_PAGE)) {
				new Setting(this.contentEl).setName(row.title).setDesc(row.description);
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
		}
		new Setting(this.contentEl).addButton((button) =>
			button
				.setButtonText("Close")
				.setCta()
				.onClick(() => this.finish()),
		);
	}

	private finish(): void {
		if (this.settled) return;
		this.settled = true;
		this.resolveReport();
		this.close();
	}
}

/** Destructive button styling compatible with minAppVersion 1.5.0 (setDestructive needs 1.13.0). */
function applyDestructiveStyle(button: ButtonComponent): ButtonComponent {
	if (requireApiVersion("1.13.0")) {
		return button.setDestructive();
	}
	return button.setWarning();
}

/** Browser-backed file handoff supported by Obsidian Desktop and Android WebViews. */
export class ObsidianPackageFileIO implements PackageFileIO {
	private readonly pendingInputCancels = new Set<() => void>();

	constructor(
		private readonly app: App,
		private readonly doc: Document,
		owner?: Component,
	) {
		owner?.register(() => this.dispose());
	}

	/** Cancel outstanding file pickers when the owning plugin unloads. */
	dispose(): void {
		for (const cancel of [...this.pendingInputCancels]) cancel();
	}

	pickZipFile(): Promise<Uint8Array | null> {
		const view = this.doc.defaultView;
		if (!view) return Promise.reject(new Error("Obsidian document window is unavailable"));
		return new Promise((resolve, reject) => {
			const input = this.doc.body.createEl("input");
			input.type = "file";
			input.accept = ".zip,application/zip";
			input.addClass("esds-hidden-file-input");
			let settled = false;
			let cancelPending: (() => void) | null = null;
			const cleanup = () => {
				input.removeEventListener("change", onChange);
				input.removeEventListener("cancel", onCancel);
				input.remove();
				if (cancelPending) this.pendingInputCancels.delete(cancelPending);
			};
			const finish = (value: Uint8Array | null, error?: Error) => {
				if (settled) return;
				settled = true;
				cleanup();
				if (error) reject(error);
				else resolve(value);
			};
			const onCancel = () => finish(null);
			cancelPending = () => finish(null);
			this.pendingInputCancels.add(cancelPending);
			const onChange = () => {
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
				void file
					.arrayBuffer()
					.then((buffer) => finish(new Uint8Array(buffer)))
					.catch((error: unknown) =>
						finish(
							null,
							error instanceof Error
								? error
								: new Error("Could not read the selected ZIP"),
						),
					);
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
		const blob = new Blob([bytes.slice().buffer], {
			type: "application/zip",
		});
		const url = view.URL.createObjectURL(blob);
		const anchor = this.doc.body.createEl("a");
		anchor.href = url;
		anchor.download = filename;
		anchor.addClass("esds-hidden-file-input");
		this.doc.body.appendChild(anchor);
		try {
			anchor.click();
		} finally {
			anchor.remove();
			view.setTimeout(() => view.URL.revokeObjectURL(url), 30_000);
		}
	}

	reviewNestedArchives(root: ParsedZipPackage): Promise<ParsedZipPackage | null> {
		if (root.nestedArchives.length === 0) return Promise.resolve(root);
		return new Promise((resolve) => {
			new NestedZipBrowserModal(this.app, root, resolve).open();
		});
	}

	chooseImportMode(): Promise<"merge" | "replace" | null> {
		return new Promise((resolve) => {
			new ImportModeModal(this.app, resolve).open();
		});
	}

	showImportReport(report: ImportReport): Promise<void> {
		return new Promise((resolve) => {
			new ImportReportModal(this.app, report, resolve).open();
		});
	}

	reviewImportEntries(
		records: readonly LibraryRecord[],
		categories: readonly CategoryRecord[],
	): Promise<ImportSelection | null> {
		return new Promise((resolve) => {
			new ImportSelectionModal(this.app, records, categories, resolve).open();
		});
	}

	reviewExportEntries(
		records: readonly LibraryRecord[],
		ownerKind: "palette" | "background",
		preselectedKeys: readonly string[],
	): Promise<ExportSelection | null> {
		return new Promise((resolve) => {
			new ExportSelectionModal(this.app, records, ownerKind, preselectedKeys, resolve).open();
		});
	}

	reviewConflicts(
		conflicts: readonly ImportConflict[],
	): Promise<ImportConflictResolutions | null> {
		if (conflicts.length === 0) return Promise.resolve({});
		return new Promise((resolve) => {
			new ImportConflictModal(this.app, conflicts, (choices) => {
				if (!choices) {
					resolve(null);
					return;
				}
				const replacements = conflicts.filter(
					(conflict) => choices[conflict.key] === "replace",
				);
				if (replacements.length === 0) {
					resolve(choices);
					return;
				}
				new ImportReplaceConfirmModal(this.app, replacements, (confirmed) =>
					resolve(confirmed ? choices : null),
				).open();
			}).open();
		});
	}
}
