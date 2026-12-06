import { getActionRecord, resolveActionId } from "./registry";
import type { ActionContext, ActionFeedback, ActionId } from "./types";

export type ActionHandler = (
	id: ActionId,
	ctx: ActionContext,
) => ActionFeedback | void | Promise<ActionFeedback | void>;

/**
 * Single dispatcher: alias resolve → record → capability → one handler (G-09).
 */
export class ActionDispatcher {
	private readonly handlers = new Map<ActionId, ActionHandler>();

	register(id: ActionId, handler: ActionHandler): void {
		const canonical = resolveActionId(id);
		if (!canonical) {
			throw new Error(`Cannot register non-canonical action id: ${id}`);
		}
		if (this.handlers.has(canonical)) {
			throw new Error(`Duplicate handler registration for ${canonical}`);
		}
		this.handlers.set(canonical, handler);
	}

	hasHandler(id: string): boolean {
		const canonical = resolveActionId(id);
		return canonical ? this.handlers.has(canonical) : false;
	}

	async dispatch(id: string, ctx: ActionContext): Promise<ActionFeedback> {
		const canonical = resolveActionId(id);
		if (!canonical) {
			return { tone: "danger", message: `Unknown action: ${id}`, urgent: true };
		}
		const record = getActionRecord(canonical);
		if (!record) {
			return { tone: "danger", message: `Missing record for ${canonical}`, urgent: true };
		}
		if (record.minStage > ctx.stageCeiling) {
			return {
				tone: "warning",
				message: `Hidden until Stage ${record.minStage}: ${canonical}`,
				profile: record.feedbackProfile,
			};
		}
		const handler = this.handlers.get(canonical);
		if (!handler) {
			return {
				tone: "warning",
				message: `No handler registered for ${canonical}`,
				profile: record.feedbackProfile,
			};
		}
		const result = await handler(canonical, ctx);
		return (
			result ?? {
				tone: "warning",
				message: `Handler for ${canonical} returned no outcome; success was not reported.`,
				profile: record.feedbackProfile,
			}
		);
	}
}
