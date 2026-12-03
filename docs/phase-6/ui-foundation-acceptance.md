# Stage 6.1 — UI Foundation acceptance record

**Branch:** `feature/stage-6-ui-foundation`  
**Status:** CODE-COMPLETE candidate — OWNER ACCEPTANCE REQUIRED  
**Runtime/device QA:** NOT VERIFIED

## Scope (6.1)

In scope:

- Namespaced design tokens (`src/features/shared-ui/tokens.ts`)
- Accessibility/lifecycle contracts (`contracts.ts`)
- Presentation primitives: button, card, text input, select, checkbox, inline message, native dialog shell (`components.ts`)
- Scoped UI stylesheet builder (`stylesheet.ts`)
- Unit/DOM-harness tests for contracts, tokens, components, CSS isolation

Out of scope (later Stage 6.x):

- Product ItemView / library screens / command palette wiring
- Mounting UI into `ESDSPlugin` as a user-visible surface
- Stage 7 persistence, production parser, ADR-002 work
- Real Obsidian Desktop/Android Runtime QA

## Traceability

| Requirement area                      | Files / tests                                      |
| ------------------------------------- | -------------------------------------------------- |
| Tokens / AMOLED shell (no Light/Dark) | `tokens.ts`, `tests/shared-ui-tokens.test.ts`      |
| Primitives + contracts                | `components.ts`, `contracts.ts`                    |
| Scoped CSS                            | `stylesheet.ts`, stylesheet isolation test         |
| Listener lifecycle                    | `registerUiListener`, component tests              |
| Dialog a11y focus return              | `createDialogShell`, component tests               |
| Responsive tokens / container rules   | `tokens.ts`, `stylesheet.ts` (device NOT VERIFIED) |

## Technology decision (G-04 spike summary)

Vanilla TypeScript + native DOM + Obsidian `Plugin` lifecycle registration. No UI framework dependency added. Native `<dialog>` for modal shell. Trade-off: unit tests use a minimal fake Document instead of a browser environment dependency.

## Explicit NOT VERIFIED

- Obsidian Desktop/Android WebView dialog behavior, TalkBack/screen reader
- Physical 48dp hit targets and leaf resize
- Performance measurements of UI at scale

## Hard constraints

Preserved: 30 semantic IDs; Palette/Background separation; no Light/Dark product variants; no table cell fills; no decorative callout system; no `:::` syntax; no production parser.
