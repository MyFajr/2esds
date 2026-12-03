# Background scope technical spike (Stage 4.4)

**Status:** Research note for Stage 4. Not a claim of runtime verification on device.  
**Date:** 2026-12-02

## Question

Which DOM node / Obsidian API scopes background styling to the **current note** in Reading View and Live Preview without leaking to sidebars, other tabs, or the workspace chrome?

## Candidates examined (code-level)

| Candidate                    | Mechanism                          | Risk                                                                      |
| ---------------------------- | ---------------------------------- | ------------------------------------------------------------------------- |
| `MarkdownPostProcessor` `el` | Section fragment                   | Often not the full-note root; background on `el` alone may miss siblings  |
| `.markdown-preview-section`  | Closest ancestor of processor `el` | Better full-note preview section; chosen as **primary Reading View root** |
| `.markdown-preview-view`     | Preview container                  | Wider; may still be note-scoped in standard layout                        |
| CM6 `.cm-editor` / `cm.dom`  | Live Preview editor root           | Chosen for LP variable application; no semantic decorations               |
| `body` / `.workspace`        | Global                             | **Rejected** — violates isolation                                         |

## Decision implemented in adapters

1. **Reading View:** `resolveReadingViewStyleRoot(el)` → `.markdown-preview-section` → `.markdown-preview-view` → `el`.
2. **Live Preview:** `resolveLivePreviewRoot(leaf)` → CM6 editor root → `contentEl` → `containerEl`.
3. Styles always under `.esds-root` + `data-esds-owned`.
4. **Cleanup:** `clearAllEsdsRoots(document)` on plugin `onunload`; leaf change clears when session is null.

## Lifecycle

- Apply: post-processor / active-leaf-change when `StylingController` has a session.
- Clear: `onunload`, session deactivate, leaf without session.
- Multiple panes: each processor invocation styles its resolved root; no global workspace selector.

## Android / Desktop proof

**NOT VERIFIED** in this Stage. Spike documents the chosen selectors for implementation; acceptance of real behaviour requires owner runtime tests.

## Fallback

If the preferred root is missing, adapters fall back to the processor element or skip. They never style `body` or `.workspace-leaf` chrome generically.
