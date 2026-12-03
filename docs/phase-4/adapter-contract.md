# Stage 4 Adapter Contract

## Reading View

- Entry: `applyReadingViewSession(root, session, { document })`
- Clear: `clearReadingViewSession(root)`
- Behaviour: marks root with `.esds-root` + `data-esds-owned`, injects one `<style data-esds-style>`, sets CSS variables via stylesheet text
- Does not parse Markdown or mutate note source
- Semantic colours apply only if elements already carry Stage-2 class names (`st-le`, …)

## Live Preview

- Capabilities: `livePreviewCapabilities()`
- `applyLivePreviewSession` / `clearLivePreviewSession` for editor root background/palette variables
- `createLivePreviewExtensions(session)` returns `[]` until ADR-002 is ACCEPTED
- No document scan, no CM6 decorations for semantic spans in this stage

## Isolation

- Namespace: `--esds-*`, class `esds-root`, attributes `data-esds-*`
- No global `body`/`html`/`workspace` selectors
- Cleanup removes owned style element content, class, and tracked variables

## Structural slots

- Tables may receive border styling, but no background is assigned to table, row, header-cell, or data-cell elements. Text roles are coloured through existing semantic classes.
- Standard Obsidian Callouts keep their native types, aliases, icons, fold state, and per-type presentation. Stage 4 must not apply one blanket `.callout` background or introduce custom Callout types.
- Stage 3 defines the Callout visual intent, but the published Palette Schema v2 material does not yet define the exact per-type JSON token shape. Do not invent that shape; type-specific palette styling remains deferred until the schema contract is explicit.

## Markup boundary clarified by owner

- The `:::` fenced-div syntax is not part of ESDS; it belongs to the flashcard markup workflow and must not be parsed or emitted by this plugin.
- Block structures use native Obsidian Callouts. Keep their built-in types, aliases, icon, fold behaviour, and Markdown content intact.
- Inline semantic markup remains PROPOSED under ADR-002; no production parser or CM6 semantic decorations until accepted.
