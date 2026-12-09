# ADR-019 — Catalog nine sort choices (Stage5 Core-03)

**Status:** ACCEPTED direction / IMPLEMENTATION IN PROGRESS  
**Date:** 2026-12-08  
**Cycle:** 04

## Context

Stage5 §9 requires nine sort choices:

1. category / default order
2. name ascending
3. name descending
4. modified/updated recent
5. modified/updated old
6. created recent
7. created old
8. used recent
9. used old

Current implementation exposes only `name | updatedAt | lastOpenedAt` and treats `lastOpenedAt` as "used".

## Decision

- Expand `CatalogSortKey` to the nine values above.
- `lastUsedAt` is the only timestamp that counts as "used"; `lastOpenedAt` remains a separate recent-view signal.
- `CatalogItem` gains required `createdAt` and `lastUsedAt` (nullable).
- Deterministic tie-break: primary key → name → id.
- UI select lists all nine labels (RU + EN).
- Preference persistence round-trips the new keys.
- Unavailable timestamps sort to a stable "unknown" bucket at the end (or start for "old" direction).

## Consequences

- Requires coordinated updates to: catalogs/types, memory-catalog-repository, library-catalog-bridge, navigation types/controller/renderer, register-actions, fixtures and tests.
- Will be delivered in one atomic commit series after full call-site audit to keep CI green.


## Cycle 04 implementation reconciliation — 2026-12-09

The earlier "implementation in progress" note is superseded at source level. The
catalog now exposes all nine canonical choices and persists the exact key
through Library Preferences. Legacy values remain accepted and are mapped to
canonical keys on hydration, avoiding a breaking snapshot migration.

The default order is `updatedAt` descending, then normalized name and stable
record ID. Numeric sort ties use name and ID. Unknown `lastUsedAt` values remain
an explicit bucket rather than being treated as a real timestamp. The Recents
destination is ordered by `lastOpenedAt`; `lastUsedAt` changes only after a
successful saved-object apply/use event.

Catalog UI pagination is now cursor-based with a shared 50-item maximum.
Cursors are bound to their filter/search/sort context; relevance ranking is
applied before the selected sort tie-break. Search covers exact name, exact
category, exact tag/keyword, word prefix, partial name and payload description.
Applied filters are shown as removable chips; Reset preserves the search query.

Automated CI for the Cycle 04 head is pending. The source-level change is not
called verified until the exact head passes typecheck, lint, formatting, tests
and production build. Separate performance measurement at large-library scale
remains open; no virtualization threshold is claimed.
