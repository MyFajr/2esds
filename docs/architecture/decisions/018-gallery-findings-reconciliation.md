# ADR-018: Gallery UX historical findings G01–G23 reconciled with mandated fixes

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/features/persistence/library-repository.ts`, `src/features/navigation/register-actions.ts`, `src/features/navigation/main-view-renderer.ts`, `src/features/styling/note-styling-service.ts`, `src/features/catalogs/*`, `src/features/shared-ui/i18n-ru.ts`
- **Task:** POST_0_1_3 gap closure, unit P1-C (re-open Stage 1–7 Gallery UX audit findings G01–G23 against current HEAD)

## Context

The Stage 1–7 audit (see `2ESDS_GALLERY_UX_GROK_AUDIT_HANDOFF_2026-12-07`)
recorded findings G01–G23. Historical findings must not be assumed open and
must not be marked fixed from UI labels or handler presence; each needs a code
path plus behavioral evidence. Hard rules from the handoff: CI first, then
diff; behavior, not source strings.

## Decision

### Mandated fixes implemented

1. **G20 — `NoteStylingService.commitPending` is awaited and part of the Save
   outcome.** `action.editor.save` awaits `commitPending`; on assignment
   persistence failure it records `ASSIGNMENT_PERSIST_FAILED` in the operation
   journal, appends a failing activity entry, and returns a warning outcome.
   The pending preview draft is kept.
2. **G21 — transactional unapply/apply/commit.** Every mutating path in
   `NoteStylingService` (`unapply`, `applySaved`, `commitPending`,
   `handleRename`, `handleDelete`, `restoreForActiveNote` cleanup) snapshots
   saved assignments, pending draft and controller branch state, persists, and
   rolls the full in-memory state back when the async save fails. Fault
   injection (`save → false`) is covered by unit tests plus an integration test
   driving the real `action.editor.save` dispatcher path.
3. **G13 — category deletion goes through the durable action boundary.** The
   renderer only navigates and dispatches `action.category.trash` (persistent
   gate: Stage 7 + healthy persistence host + explicit confirmation), the
   handler mutates the repository and triggers `session.afterMutation()`
   flush/readback. No renderer repository mutation.
4. **G14 — third disposition "move to same-kind destination".**
   `trashCategory` accepts `disposition: "uncategorized" | "block" | "move"`
   with `destinationCategoryId`; the repository and the action handler both
   validate that the destination exists, is not trashed, differs from the
   deleted category, and has the same `ownerKind` (cross-kind is rejected with
   a visible warning). The delete panel renders a same-kind destination select
   plus the move button only when a destination exists.
5. **G15 — real UI → action → persistence → reload scenarios.**
   `albums-and-selection.test.ts` now drives the real renderer + dispatcher +
   `LibrarySession` host for every disposition: uncategorized (items
   unassigned, restore reassigns), move (items land in the same-kind
   destination and survive `loadLibraryFromPluginData` readback into a fresh
   repository), block (refuses non-empty, allows empty), cross-kind/missing
   destination and unconfirmed trash rejected at the boundary.
6. **G01 — page size 50** in `renderCatalog` (already at HEAD, kept).
7. **G02 — cursor request/continuation.** `MemoryCatalogRepository.queryWithCursor`
   implements keyset continuation over the same deterministic filter/sort with
   the id tie-break; cursors are opaque base64url tokens; a malformed or
   mode-mismatched cursor yields explicit `out-of-range` instead of a silent
   restart. Behavioral tests prove no gaps/duplicates across pages, stability
   under insertions between continuation requests, equivalence with index
   pagination on an unchanged list, and keyset semantics for
   `updatedAt`/`lastOpenedAt` modes.

### Reconciliation fixes

8. **G03 — quick chips show display names** resolved from
   `listCategoriesOrdered(kind)` (categoryId only as fallback when the
   durable library is unavailable).
9. **G04 — hidden categories are excluded from the quick strip** by default;
   the albums view keeps the explicit "show hidden" toggle so hidden albums
   stay manageable.
10. **G07/G08 — view preference round-trip is lossless for sort:**
    `syncViewPreferences` maps `lastOpenedAt → "last-used-desc"` (previously
    collapsed to `updated-desc`); a behavioral test drives the sort select,
    asserts the persisted preference, and re-hydrates it into a fresh renderer.

### Dispositions recorded (verified against current HEAD, no code change)

- **G05/G06 (filter/sort option set):** the designed surface is
  favorites/recents filters and name/updated/last-opened sort, rendered from
  `state.filter*`/`state.sortKey` with visible controls; broader filter keys
  are not part of the Gallery contract. Not applicable beyond evidence.
- **G09 (details preview roles):** `renderDetails` renders **all**
  `semanticClassIds` with `data-esds-role-count`; the historical 8-of-30 limit
  is gone. Inline-style fidelity of each role is P1-A scope.
- **G10 (background preview):** preview uses the production engine
  (`backgroundRecordToPlan` → `buildRenderPlan` → `buildBackgroundCssVariables`);
  legacy records degrade to an explicitly labeled solid (`data-esds-bg-source`
  = `legacy-solid`), never fabricated gradients.
- **G11 (category covers):** `resolveCoverItemId` validates type, owner
  category, membership and trashed state with a label fallback; deterministic,
  non-synthetic. Richer representative covers are P1-D scope.
- **G12 (Apply in Details):** `renderDetails` renders «Применить» dispatching
  `action.palette.apply`/`action.background.apply`.
- **G16 (string-only tests):** superseded for the delete/cursor/prefs areas by
  the behavioral suites above; the renderer guard test asserting no direct
  `library.trashCategory` call is kept as a belt-and-braces check.
- **G17 (metadata editor):** deliberately unsupported with a visible warning
  ("Metadata editor needs explicit description/tags input; no values were
  changed") — matches the "unsupported + visible warning" class.
- **G18 (search history):** search history is not stored by the plugin; the
  clear action is an explicit no-op warning. Recorded as deliberately
  unsupported with a visible warning.
- **G19 (refresh semantics):** `action.library.refresh` reports
  "Library refreshed (in-memory)" — honest labeling of the in-memory refresh.
- **G22 (Category UI vs repository):** renderer album operations (rename, pin,
  hide, reorder, delete) all dispatch canonical actions; the delete path now
  has behavioral boundary tests (see 5).
- **G23 (handler coverage without semantics):** canonical registry + feedback
  profiles remain; semantics for the delete and save flows are now covered by
  behavior tests, narrowing the gap to the remaining Stage 6 stub actions,
  which keep explicit warning outcomes.

## Evidence

- `tests/unit/styling/note-styling-service.test.ts` — fault-injection matrix
  (commit/apply/unapply/rename/delete rollbacks, pending-draft survival).
- `tests/integration/stage7-editor-save.test.ts` — Save outcome includes
  assignment persistence; journal + activity records on failure.
- `tests/unit/gallery/albums-and-selection.test.ts` — UI-driven disposition
  matrix, persistence readback through `loadLibraryFromPluginData`, restore
  semantics, chip names/hidden handling, preference round-trip.
- `tests/unit/catalog-cursor-continuation.test.ts` — cursor walk, insertion
  storm, mode semantics, malformed-cursor rejection, index-page equivalence.
- Full suite: 719 tests green; `npm run check:full` before commit.

## Consequences

- Failure of a note-assignment save can no longer desynchronize memory from
  persisted state; the draft survives and the user sees a precise warning.
- Category deletion now covers all three dispositions with same-kind
  destination safety, recoverable through the existing trash restore path.
- Continuation-based consumers can page the catalog without offset drift;
  the redraw-per-state renderer keeps deterministic index pagination.
- Remaining Gallery work (richer previews, representative covers) is P1-D.


## Cycle 04 reconciliation — 2026-12-09

The previous reference to deterministic index pagination is superseded for the
catalog UI: rendered gallery pages now use keyset cursor continuation with a
50-item cap, a bounded query cache, cached category summaries and binary-search
cursor positioning. The index query remains available for explicit snapshot
operations such as Select All.

Search now carries category names, tags and payload descriptions into the
catalog projection and applies the Stage 5 relevance tiers before the selected
sort tie-break. Cursor tokens are bound to the query fingerprint. The bridge
indexes recent-open events in one pass rather than scanning the recents list
once per item.

These changes are source-level only until exact-head CI passes. Large-library
device performance and memory usage have not been measured; virtualization
remains deferred until evidence demonstrates that bounded 50-item pages and
the query cache are insufficient.
