/**
 * Small native-DOM presentation primitives for the 2ESDS UI shell.
 * No component performs a business operation or writes persistent data.
 */
import {
	buildDescribedByIds,
	registerUiListener,
	resolveAccessibleName,
	type UiLifecycleOwner,
} from "./contracts";

export interface ButtonProps {
	readonly label: string;
	readonly accessibleName?: string;
	/** Lucide/Obsidian icon id for host setIcon — metadata only in Stage 6.7. */
	readonly iconKey?: string;
	readonly disabled?: boolean;
	readonly className?: string;
	readonly onActivate?: (event: MouseEvent) => void;
}

export interface CardProps {
	readonly title: string;
	readonly description?: string;
	readonly className?: string;
}

export interface TextInputProps {
	readonly id: string;
	readonly label: string;
	readonly value?: string;
	readonly placeholder?: string;
	readonly required?: boolean;
	readonly disabled?: boolean;
	readonly description?: string;
	readonly error?: string;
	readonly onValueChange?: (value: string) => void;
}

export interface SelectOption {
	readonly value: string;
	readonly label: string;
	readonly disabled?: boolean;
}

export interface SelectProps {
	readonly id: string;
	readonly label: string;
	readonly value?: string;
	readonly options: readonly SelectOption[];
	readonly disabled?: boolean;
	readonly onValueChange?: (value: string) => void;
}

export interface CheckboxProps {
	readonly id: string;
	readonly label: string;
	readonly checked?: boolean;
	readonly disabled?: boolean;
	readonly onCheckedChange?: (checked: boolean) => void;
}

export interface InlineMessageProps {
	readonly message: string;
	readonly tone?: "neutral" | "success" | "warning" | "danger";
	readonly urgent?: boolean;
}

export interface TextInputView {
	readonly root: HTMLDivElement;
	readonly input: HTMLInputElement;
	readonly error: HTMLParagraphElement | null;
}

export interface SelectView {
	readonly root: HTMLDivElement;
	readonly select: HTMLSelectElement;
}

function createLabel(document: Document, id: string, text: string): HTMLLabelElement {
	const label = document.createElement("label");
	label.className = "esds-ui-label";
	label.htmlFor = id;
	label.textContent = text;
	return label;
}

/**
 * Attempt to render a Lucide/Obsidian icon via the host `setIcon` API when available.
 * Falls back silently when the host API is absent (tests / non-Obsidian environments).
 * Icon is never the sole accessible name; label / aria-label always remain.
 */
function trySetHostIcon(element: HTMLElement, iconKey: string | undefined): void {
	if (!iconKey || typeof iconKey !== "string" || iconKey.length === 0) return;
	try {
		// Dynamic require keeps pure unit tests free of the obsidian module.
		const obsidian = require("obsidian") as { setIcon?: (el: HTMLElement, id: string) => void };
		if (typeof obsidian?.setIcon === "function") {
			obsidian.setIcon(element, iconKey);
		}
	} catch {
		// Host module unavailable — leave text-only button.
	}
}

export function createButton(
	document: Document,
	owner: UiLifecycleOwner,
	props: ButtonProps,
): HTMLButtonElement {
	const button = document.createElement("button");
	button.type = "button";
	button.className = ["esds-ui-button", props.className].filter(Boolean).join(" ");
	button.setAttribute("aria-label", resolveAccessibleName(props));
	button.disabled = props.disabled ?? false;

	const append = (parent: HTMLElement, child: HTMLElement): void => {
		const anyParent = parent as HTMLElement & { append?: (...nodes: Node[]) => void };
		if (typeof anyParent.append === "function") {
			anyParent.append(child);
		} else if (typeof parent.appendChild === "function") {
			parent.appendChild(child);
		}
	};

	if (props.iconKey) {
		const iconSpan = document.createElement("span");
		iconSpan.className = "esds-ui-button-icon";
		iconSpan.setAttribute("aria-hidden", "true");
		trySetHostIcon(iconSpan, props.iconKey);
		append(button, iconSpan);
	}

	const labelSpan = document.createElement("span");
	labelSpan.className = "esds-ui-button-label";
	labelSpan.textContent = props.label;
	append(button, labelSpan);

	if (props.onActivate) {
		registerUiListener(owner, button, "click", props.onActivate);
	}
	return button;
}

export interface IconButtonProps {
	readonly accessibleName: string;
	readonly iconKey?: string;
	readonly disabled?: boolean;
	readonly className?: string;
	readonly onActivate?: (event: MouseEvent) => void;
}

export function createIconButton(
	document: Document,
	owner: UiLifecycleOwner,
	props: IconButtonProps,
): HTMLButtonElement {
	const button = document.createElement("button");
	button.type = "button";
	button.className = ["esds-ui-button", "esds-ui-icon-button", props.className]
		.filter(Boolean)
		.join(" ");
	button.setAttribute("aria-label", props.accessibleName);
	button.disabled = props.disabled ?? false;
	const append = (parent: HTMLElement, child: HTMLElement): void => {
		const anyParent = parent as HTMLElement & { append?: (...nodes: Node[]) => void };
		if (typeof anyParent.append === "function") anyParent.append(child);
		else if (typeof parent.appendChild === "function") parent.appendChild(child);
	};
	const iconSpan = document.createElement("span");
	iconSpan.className = "esds-ui-button-icon";
	iconSpan.setAttribute("aria-hidden", "true");
	trySetHostIcon(iconSpan, props.iconKey);
	append(button, iconSpan);
	if (props.onActivate) {
		registerUiListener(owner, button, "click", props.onActivate);
	}
	return button;
}

export function createCard(document: Document, props: CardProps): HTMLElement {
	const card = document.createElement("article");
	card.className = ["esds-ui-card", props.className].filter(Boolean).join(" ");
	const heading = document.createElement("h3");
	heading.className = "esds-ui-card-title";
	heading.textContent = props.title;
	card.append(heading);
	if (props.description) {
		const description = document.createElement("p");
		description.className = "esds-ui-card-description";
		description.textContent = props.description;
		card.append(description);
	}
	return card;
}

export function createTextInput(
	document: Document,
	owner: UiLifecycleOwner,
	props: TextInputProps,
): TextInputView {
	const root = document.createElement("div");
	root.className = "esds-ui-field";
	const label = createLabel(document, props.id, props.label);
	const input = document.createElement("input");
	input.className = "esds-ui-input";
	input.type = "text";
	input.id = props.id;
	input.value = props.value ?? "";
	input.placeholder = props.placeholder ?? "";
	input.required = props.required ?? false;
	input.disabled = props.disabled ?? false;

	let descriptionId: string | undefined;
	if (props.description) {
		descriptionId = `${props.id}-description`;
		const description = document.createElement("p");
		description.className = "esds-ui-field-description";
		description.id = descriptionId;
		description.textContent = props.description;
		root.append(label, input, description);
	} else {
		root.append(label, input);
	}

	let error: HTMLParagraphElement | null = null;
	if (props.error) {
		const errorId = `${props.id}-error`;
		error = document.createElement("p");
		error.className = "esds-ui-field-error";
		error.id = errorId;
		error.setAttribute("role", "alert");
		error.textContent = props.error;
		input.setAttribute("aria-invalid", "true");
		input.setAttribute(
			"aria-describedby",
			buildDescribedByIds(descriptionId, errorId) ?? errorId,
		);
		root.append(error);
	} else if (descriptionId) {
		input.setAttribute("aria-describedby", descriptionId);
	}

	if (props.onValueChange) {
		registerUiListener(owner, input, "input", () => props.onValueChange?.(input.value));
	}
	return { root, input, error };
}

export function createSelect(
	document: Document,
	owner: UiLifecycleOwner,
	props: SelectProps,
): SelectView {
	const select = document.createElement("select");
	select.className = "esds-ui-input";
	select.id = props.id;
	select.disabled = props.disabled ?? false;
	for (const optionProps of props.options) {
		const option = document.createElement("option");
		option.value = optionProps.value;
		option.textContent = optionProps.label;
		option.disabled = optionProps.disabled ?? false;
		select.append(option);
	}
	if (props.value !== undefined) select.value = props.value;
	const label = createLabel(document, props.id, props.label);
	const field = document.createElement("div");
	field.className = "esds-ui-field";
	field.append(label, select);
	select.dataset.esdsField = "select";
	if (props.onValueChange) {
		registerUiListener(owner, select, "change", () => props.onValueChange?.(select.value));
	}
	return { root: field, select };
}

export function createCheckbox(
	document: Document,
	owner: UiLifecycleOwner,
	props: CheckboxProps,
): HTMLLabelElement {
	const label = document.createElement("label");
	label.className = "esds-ui-checkbox";
	const input = document.createElement("input");
	input.type = "checkbox";
	input.id = props.id;
	input.checked = props.checked ?? false;
	input.disabled = props.disabled ?? false;
	const text = document.createElement("span");
	text.textContent = props.label;
	label.append(input, text);
	if (props.onCheckedChange) {
		registerUiListener(owner, input, "change", () => props.onCheckedChange?.(input.checked));
	}
	return label;
}

export function createInlineMessage(document: Document, props: InlineMessageProps): HTMLDivElement {
	const message = document.createElement("div");
	message.className = `esds-ui-message esds-ui-message-${props.tone ?? "neutral"}`;
	message.setAttribute("role", props.urgent ? "alert" : "status");
	message.setAttribute("aria-live", props.urgent ? "assertive" : "polite");
	message.textContent = props.message;
	return message;
}

export interface DialogProps {
	readonly id: string;
	readonly title: string;
	readonly description?: string;
	readonly closeLabel?: string;
	readonly onClose?: () => void;
}

export interface DialogView {
	readonly root: HTMLDialogElement;
	readonly content: HTMLDivElement;
	readonly footer: HTMLElement;
	open(trigger?: HTMLElement): void;
	close(): void;
}

/**
 * Native modal shell. The browser owns modal focus containment and Escape handling;
 * the owning Obsidian Component owns listeners and disposal.
 */
export function createDialogShell(
	document: Document,
	owner: UiLifecycleOwner,
	props: DialogProps,
): DialogView {
	const root = document.createElement("dialog");
	root.className = "esds-ui-dialog";
	root.id = props.id;
	root.setAttribute("aria-modal", "true");
	root.setAttribute("aria-labelledby", `${props.id}-title`);
	root.tabIndex = -1;

	const header = document.createElement("header");
	header.className = "esds-ui-dialog-header";
	const title = document.createElement("h2");
	title.className = "esds-ui-dialog-title";
	title.id = `${props.id}-title`;
	title.textContent = props.title;
	header.append(title);

	if (props.description) {
		const description = document.createElement("p");
		description.className = "esds-ui-dialog-description";
		description.id = `${props.id}-description`;
		description.textContent = props.description;
		root.setAttribute("aria-describedby", description.id);
		header.append(description);
	}

	const content = document.createElement("div");
	content.className = "esds-ui-dialog-content";
	const footer = document.createElement("footer");
	footer.className = "esds-ui-dialog-footer";
	const closeButton = createButton(document, owner, {
		label: props.closeLabel ?? "Close",
		onActivate: () => root.close(),
	});
	footer.append(closeButton);
	root.append(header, content, footer);

	let opener: HTMLElement | null = null;
	const restoreFocus = (): void => {
		if (opener?.isConnected) opener.focus();
		opener = null;
	};
	registerUiListener(owner, root, "close", () => {
		restoreFocus();
		props.onClose?.();
	});
	owner.register(() => {
		if (root.open) root.close();
		restoreFocus();
		root.remove();
	});

	return {
		root,
		content,
		footer,
		open(trigger) {
			const active = document.activeElement;
			opener =
				trigger ??
				(active && typeof (active as HTMLElement).focus === "function"
					? (active as HTMLElement)
					: null);
			root.showModal();
			// Close control is always present; focus it after showModal for predictable a11y.
			closeButton.focus();
		},
		close() {
			if (root.open) root.close();
		},
	};
}
