# ADR-019: All 30 semantic IDs hold a structural visual contract in both views

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `tests/unit/semantic-classes/all-ids-visual-contract.test.ts`, `tests/fixtures/semantic-markup/`, `src/core/semantic-classes/*`, `src/platform/obsidian/reading-view/semantic-dom.ts`, `src/platform/obsidian/live-preview/semantic-decoration.ts`
- **Task:** POST_0_1_3 gap closure, unit P1-A (structural visual contract for semantic classes across Reading View and Live Preview)

## Context

The approved registry defines exactly 30 semantic class IDs
(`src/core/semantic-classes/ids.ts`), all with `scope: "inline"` (ADR-004).
Prior to this unit, per-ID visual verification was partial: existing tests
covered representative IDs (for example `st-fo`, `st-lt`, `st-de`) in
isolation, and the hard-to-support cases — foreign-language fragments
(`st-fo`) and single-character graphemes (`st-lt`, including Cyrillic
letters and punctuation-only fragments) — had no end-to-end fixture
coverage in either view.

There is no requirement (and no mandate) to add token-level syntax
highlighting: ADR-011 deliberately defers Prism/CM6 theme token mapping. That
deferral stays **scoped**: code chrome (fences, inline code exclusion) is in
scope and tested; token-level theme mapping remains deferred. No parity with
syntax-highlight themes is claimed here.

## Decision

1. **A structural visual contract now covers all 30 IDs in both views.**
   `tests/unit/semantic-classes/all-ids-visual-contract.test.ts` iterates the
   canonical `semanticClassIds` array and asserts, per ID:
    - **Reading View:** `decorateSemanticSpans` rewrites exactly one span,
      the wrapper carries `data-esds-semantic="1"` plus the exact class, and
      the text content is preserved verbatim.
    - **Live Preview:** `computeSemanticDecorations` emits exactly one mark
      decoration per line with the exact class. The mark covers the full
      markup literal `[x]{.st-xx}` (production behavior: bracket hiding is the
      markdown parser's job; the semantic mark must span the whole construct
      so the styled region survives bracket concealment).
2. **Inline-only applicability is asserted at the registry level.** Every
   definition resolved through `findSemanticClassDefinition` has
   `scope === "inline"`, and the registry order matches the canonical ID
   order (30 entries).
3. **Code exclusion is behavioral.** Markup inside a fenced code block
   produces zero decorations in Live Preview, matching the Reading View
   exclusion of code regions.
4. **Hard fixtures for the known-difficult IDs.** Two fixtures exercise
   end-to-end parsing and decoration in both views:
    - `tests/fixtures/semantic-markup/st-fo-foreign-fragments.md` — six
      foreign-language fragments (English, German, French, Russian) marked
      `st-fo`.
    - `tests/fixtures/semantic-markup/st-lt-single-characters.md` — seven
      single-character / short grapheme fragments (`A`, `a`, `ъ`, `Ё`, `th`,
      `ough`, `-ed`) marked `st-lt`, including Cyrillic and punctuation-only
      content.

## Evidence

- `npx vitest run tests/unit/semantic-classes/all-ids-visual-contract.test.ts`
  — 38 tests, all passing (30 Reading View, 1 registry contract, 2 Live
  Preview batch, 4 fixture views × 2, 1 fixture content check).
- Full suite and `npm run check:full` pass on the commit carrying this ADR
  (see cycle report for the exact counts).

## Consequences

- Any regression that drops one of the 30 IDs from either view's decoration
  path, changes the canonical registry order, or widens scope beyond inline
  now fails a named test.
- The st-fo / st-lt fixtures double as documentation of the intended usage
  for the two hardest semantic classes.
- ADR-011 remains a scoped deferral; this ADR adds no token-level theme
  mapping and does not close it.
