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
