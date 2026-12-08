# ADR-010: Callout colour host contract (Obsidian --callout-color)

**Status:** Accepted  
**Date:** 2026-12-08

## Context

Obsidian styles callouts with `--callout-color` as a comma-separated RGB triplet consumed as `rgb(var(--callout-color))`. Plugin minAppVersion remains 1.5.0; dual emission is required for hosts that ignore the variable.

## Decision

1. Emit `--callout-color: R, G, B` from palette tokens/roles (not a hard-coded neon table).
2. Also set explicit `border`/`background`/`title color` using the same RGB so older or partial hosts still show accents.
3. Do not raise minAppVersion solely for callout variables until host matrix proves 1.5.0 insufficient.

## Consequences

- Tests assert RGB emission from palette, not fixed core table.
- Unknown custom callout types remain unstyled by ESDS.
