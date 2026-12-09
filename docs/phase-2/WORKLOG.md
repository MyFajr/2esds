# Stage 2 work log

## Current state

- Current subphase: 2.4 matrix v1 + registry semantics aligned to approved catalog v1.1 (alignment is committed)
- Status: READY_FOR_OWNER_REVIEW (matrix/ADR still open by design)
- Implementation branch: feature/phase-2-semantic-classes
- Base branch: foundation/phase-1-project-foundation
- Main Stage 2 implementation and matrix v1: PR #10
- Markup format recommendation: ADR-002 included in PR #10 (remains PROPOSED pending Obsidian tests)
- CI run #58 exposed two stale test expectations after the matrix update; both were corrected.
- CI run 46735564324 (workflow run #63) passed on HEAD `54af6f65ad138b01f787c8e47b632397189982ae`: install, typecheck, lint, format check, tests and build all succeeded.
- Independent Grok audit of PR #10 is completed; the only confirmed remark is AUD-34-001 (stale WORKLOG state), fixed by this update.
- Next concrete action: owner review of PR #10, and real Obsidian Desktop/Android verification before the ADR-002 decision.

## Gates

| Gate                   | Status  | Evidence                                                                                                                                                                                                       |
| ---------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.0 baseline           | PASS    | docs/phase-2/baseline.md; CI run #35 on cede595                                                                                                                                                                |
| 2.1 semantic catalogue | PASS    | docs/phase-2/semantic-catalog.md + registry aligned to approved catalog v1.1; 30 IDs, groups 6/8/4/5/7                                                                                                         |
| 2.2 markup ADR         | PARTIAL | ADR-002 recommends Pandoc-style bracketed spans and fenced divs; remains PROPOSED until real Obsidian Desktop/Android tests                                                                                    |
| 2.3 typed registry     | PASS    | src/core/semantic-classes/; baseline PR #10 CI run #49 green                                                                                                                                                   |
| 2.4 rules and matrix   | PARTIAL | docs/phase-2/combination-matrix.md; matrix v1: 32 ALLOWED, 12 DISALLOWED, 39 CONTEXTUAL, 352 UNDECIDED; implementation in PR #10; CI run 46735564324 green on HEAD `54af6f6`; independent Grok audit completed |
| 2.5 validator and API  | PARTIAL | contextual conditions and disallowed reasons included in diagnostics; implementation in PR #10; CI run 46735564324 green on HEAD `54af6f6`; scope-related validation still depends on the ADR-002 decision     |
| 2.6 tests              | PASS    | exhaustive 435-pair, symmetry, status-count and diagnostic tests; implementation in PR #10; CI run 46735564324 green on HEAD `54af6f6`                                                                         |
| 2.7 documentation      | PARTIAL | semantic catalog (v1.1, approved), combination matrix, ADR-002 and work log; ADR-002 remains PROPOSED                                                                                                          |
| 2.8 audit and handoff  | PARTIAL | PR #10 includes Stage 2, matrix v1 and the markup ADR recommendation                                                                                                                                           |

## Changes in the matrix follow-up

- Updated `src/core/semantic-classes/rules.ts` with 83 explicit pair rules.
- Remaining 352 pairs use the safe `undecided` default.
- Updated validator diagnostics to include contextual conditions and disallowed reasons.
- Exported `getSemanticCombinationRule` from the public API.
- Updated validation tests and added exhaustive matrix tests for all 435 unordered pairs.
- Updated `docs/phase-2/combination-matrix.md` to record the initial conservative matrix v1.
- No parser, palette, CSS, UI, Vault scan, or note mutation was added.
- PR #13 (closed as superseded; changes consolidated into PR #10): https://github.com/MyFajr/2esds/pull/13

## Open issues

- ADR-002 cannot be ACCEPTED without Obsidian Desktop/Android verification.
- Class scopes remain `undecided` until the markup format is accepted and tested.
- 352 pair statuses remain `UNDECIDED`; this is intentional and they are not treated as allowed.
- The full Stage 2 source specification is not committed in the repository; the semantic catalog and original project specification remain the reference materials.
- PR #11, #12 and #13 were closed as superseded and their changes are consolidated into PR #10; review and merge PR #10 only.

## Handoff

- Start with docs/phase-2/baseline.md, this work log, semantic-catalog.md, combination-matrix.md and ADR-002.
- PR #10 contains the Stage 2 implementation, accepted conservative matrix v1, exhaustive tests and markup ADR recommendation.
- PR #11, #12 and #13 were closed as superseded; their changes were consolidated into PR #10.
- Main unresolved technical risk: Obsidian rendering/editor behaviour is NOT VERIFIED on Desktop or Android.

## Addendum 2026-12-08 (post-0.1.3)

- ADR-004 scope set to `inline` for all 30 IDs in registry + validation.
- Residual visual contract work continues on `feature/android-gallery-ux` (Draft PR #28).
- Host Obsidian/Android QA remains owner-gated; CI is not host evidence.


## Cycle 04 status reconciliation — 2026-12-09

Historical entries above remain unchanged. Their statements that ADR-002 is
PROPOSED or cannot be accepted without device verification are superseded by
the accepted owner decision recorded in ADR-002 on 2026-12-06. ADR-004 was
accepted on 2026-12-07 and fixes the production inline scope to all 30 canonical
IDs. Host Desktop/Android rendering verification remains a separate runtime
evidence item; it is not a prerequisite for the recorded owner decision.

The 435 unordered-pair matrix remains conservative: 83 explicit rules and
352 `UNDECIDED` pairs. `UNDECIDED` is not treated as ALLOWED. The current
Cycle 04 audit rechecks symmetry, contextual predicates and diagnostics against
the implementation and tests; no blanket promotion of undecided pairs is
authorized.
