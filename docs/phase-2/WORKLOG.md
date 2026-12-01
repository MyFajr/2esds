# Stage 2 work log

## Current state

- Current subphase: 2.4 matrix v1 implemented in a follow-up PR; CI/review pending
- Status: PARTIAL (matrix v1 and tests prepared; markup ADR and 352 pair decisions remain open)
- Implementation branch: implementation/phase-2-combination-matrix-v1
- Base branch: feature/phase-2-semantic-classes
- Main Stage 2 implementation: PR #10; this matrix implementation: PR #13
- Next concrete action: inspect CI for PR #13; review the matrix and markup ADR; perform real Obsidian Desktop/Android tests before accepting ADR-002.

## Gates

| Gate | Status | Evidence |
| --- | --- | --- |
| 2.0 baseline | PASS | docs/phase-2/baseline.md; CI run #35 on cede595 |
| 2.1 semantic catalogue | PARTIAL | docs/phase-2/semantic-catalog.md; 30 IDs and 5 groups; descriptive PROPOSED fields still need review |
| 2.2 markup ADR | PARTIAL | ADR-002 recommends Pandoc-style bracketed spans and fenced divs; remains PROPOSED until real Obsidian Desktop/Android tests |
| 2.3 typed registry | PASS | src/core/semantic-classes/; baseline PR #10 CI run #49 green |
| 2.4 rules and matrix | PARTIAL | docs/phase-2/combination-matrix.md; matrix v1: 32 ALLOWED, 12 DISALLOWED, 39 CONTEXTUAL, 352 UNDECIDED; implementation in PR #13 pending CI/review |
| 2.5 validator and API | PARTIAL | contextual conditions and disallowed reasons included in diagnostics; PR #13 pending CI |
| 2.6 tests | PARTIAL | exhaustive 435-pair, symmetry, status-count and diagnostic tests added in PR #13; pending CI |
| 2.7 documentation | PARTIAL | semantic catalog, combination matrix, ADR-002 and work log; some catalog editorial fields remain PROPOSED |
| 2.8 audit and handoff | PARTIAL | PR #10 remains separate; PR #11 markup ADR proposal; PR #12 matrix documentation proposal; PR #13 matrix implementation |

## Changes in the matrix follow-up

- Updated `src/core/semantic-classes/rules.ts` with 83 explicit pair rules.
- Remaining 352 pairs use the safe `undecided` default.
- Updated validator diagnostics to include contextual conditions and disallowed reasons.
- Exported `getSemanticCombinationRule` from the public API.
- Updated validation tests and added exhaustive matrix tests for all 435 unordered pairs.
- Updated `docs/phase-2/combination-matrix.md` to record the initial conservative matrix v1.
- No parser, palette, CSS, UI, Vault scan, or note mutation was added.
- PR #13: https://github.com/MyFajr/2esds/pull/13

## Open issues

- ADR-002 cannot be ACCEPTED without Obsidian Desktop/Android verification.
- Class scopes remain `undecided` until the markup format is accepted and tested.
- 352 pair statuses remain `UNDECIDED`; this is intentional and they are not treated as allowed.
- Catalog labels, `whenNotToUse` wording and examples remain partly PROPOSED.
- The full Stage 2 source specification is not committed in the repository; the semantic catalog and original project specification remain the reference materials.
- PR #10, #11, #12 and #13 must be reviewed independently; do not merge a docs proposal and code implementation blindly.

## Handoff

- Start with docs/phase-2/baseline.md, this work log, semantic-catalog.md, combination-matrix.md and ADR-002.
- PR #10 is the original Stage 2 implementation.
- PR #11 contains the markup format recommendation.
- PR #12 contains the matrix documentation proposal.
- PR #13 contains the matrix v1 implementation and exhaustive tests.
- Main unresolved technical risk: Obsidian rendering/editor behaviour is NOT VERIFIED on Desktop or Android.
