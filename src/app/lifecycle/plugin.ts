/**
 * 2ESDS plugin entry — Stage 4 lifecycle wiring.
 *
 * Registers Reading View post-processor and Live Preview leaf handler.
 * Does not enable production markup parser (ADR-002 PROPOSED).
 */

import { Plugin } from "obsidian";
import { StylingController } from "../../features/styling/styling-controller";
import {
	clearAllEsdsRoots,
	registerReadingViewProcessor,
} from "../../platform/obsidian/reading-view/reading-view-adapter";
import { registerLivePreviewLeafHandler } from "../../platform/obsidian/live-preview/live-preview-adapter";
import type { StyleSession } from "../../core/visualization/apply";

export class ESDSPlugin extends Plugin {
	private controller: StylingController | null = null;

	override async onload(): Promise<void> {
		this.controller = new StylingController({
			capabilities: {
				kind: "reading-view",
				effectProviders: ["esds.core"],
				maxBackgroundLayers: 8,
				cssVariables: true,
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
		this.controller?.deactivate();
		this.controller = null;
	}

	/** Exposed for Stage 5 UI / commands — not used by Stage 4 UI. */
	getStylingController(): StylingController | null {
		return this.controller;
	}
}
