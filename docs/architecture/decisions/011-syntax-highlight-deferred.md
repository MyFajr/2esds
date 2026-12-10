# ADR-011: Token-level syntax highlighting deferred

**Status:** Accepted (defer)  
**Date:** 2026-12-08

## Context

Original product § code/syntax asks for language-construct highlighting under palette control. Current engine styles inline/`pre` chrome (`--esds-code-*`) only.

## Decision

1. Code **chrome** (background, foreground, font) is in scope and implemented via structural/code bags.
2. **Token-level** Prism/CM6 theme mapping is deferred until a dedicated Stage with host adapter tests.
3. Valid `paletteEffects` / non-CSS accessibility bags are retained as metadata with diagnostics; they do not emit CSS.

## Consequences

- Do not claim full syntax-theme parity in 0.1.3.
- Future work: adapter-bound token CSS variables under `--esds-*` only.
