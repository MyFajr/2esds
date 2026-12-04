# G-04 — UI technology decision (Stage 6.1)

**Status:** ACCEPTED WITH CONDITIONS (owner)  
**Date recorded in code tree:** 2026-12-04  
**Branch:** `feature/stage-6-ui-foundation`

## Decision

Use **Vanilla TypeScript + native DOM + Obsidian Plugin lifecycle** for plugin-owned UI. No React/Svelte/Vue or other UI framework dependency.

## Evidence from spike / foundation

- Native factories under `src/features/shared-ui/` build button, card, field, select, checkbox, message, and `<dialog>` shells.
- Listeners register through `UiLifecycleOwner` and are removed on dispose.
- Styles are built as a string under `.esds-ui` only (`buildUiStylesheet`).
- Unit tests use a minimal fake Document — no extra test runtime dependency was required for contracts, lifecycle, or CSS isolation checks.

## Trade-offs

| Benefit                                  | Cost                                                               |
| ---------------------------------------- | ------------------------------------------------------------------ |
| Zero framework bundle weight             | Less ergonomic than a component framework for large trees          |
| Aligns with Obsidian `Component` cleanup | Manual a11y/focus discipline                                       |
| Easy to unit-test factories              | `document.createElement` triggers `prefer-create-el` lint warnings |

## Rejected options

- Adding a UI framework: not justified by spike evidence; would expand bundle and review surface.
- Relying on Obsidian theme CSS variables for the shell: rejected — fixed AMOLED shell is required; host theme independence is intentional.

## Review trigger

Revisit only if a future Stage 6 screen proves unmaintainable without a framework **and** owner authorizes a dependency exception.

## Related

- Owner G-04 acceptance with conditions (canonical TZ context).
- Stage 6.1 acceptance record: `docs/phase-6/ui-foundation-acceptance.md`.
