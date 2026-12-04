import { getAction } from "./registry";
import type { ActionContext, ActionFeedback, ActionId } from "./types";

export type ActionHandler = (
	id: ActionId,
	ctx: ActionContext,
) => ActionFeedback | void | Promise<ActionFeedback | void>;

/**
 * Single dispatcher for stable Action IDs (G-09: one handler path per ID).
 */
export class ActionDispatcher {
	private readonly handlers = new Map<ActionId, ActionHandler>();

	register(id: ActionId, handler: ActionHandler): void {
		this.handlers.set(id, handler);
	}

	async dispatch(id: ActionId, ctx: ActionContext): Promise<ActionFeedback> {
		const def = getAction(id);
		if (!def) {
			return { tone: "danger", message: `Unknown action: ${id}`, urgent: true };
		}
		if (!def.capability(ctx)) {
			return { tone: "warning", message: `Action unavailable: ${def.title}` };
		}
		const handler = this.handlers.get(id);
		if (!handler) {
			return { tone: "danger", message: `No handler for ${id}`, urgent: true };
		}
		const result = await handler(id, ctx);
		return result ?? { tone: "success", message: def.title };
	}
}
