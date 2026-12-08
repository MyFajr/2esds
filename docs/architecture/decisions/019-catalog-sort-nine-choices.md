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
