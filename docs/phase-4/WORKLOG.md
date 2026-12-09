# Stage 4 WORKLOG — Rendering Engine

**Branch:** `feature/phase-4-rendering-engine`  
**Base:** `origin/feature/phase-2-semantic-classes`  
**Date started:** 2026-12-02  
**Last update:** 2026-12-02 (contract discovery)

## Current status

**Gate 4.0:** PARTIALLY UNBLOCKED after discovery of Stage 3 Extension contracts.

Schema-dependent implementation may proceed using the normative documents found on TZ branch `docs/phase-3-effects-builder-spec`, subject to owner confirmation that this branch is the approved Stage 3 contract set.

ADR-002 remains PROPOSED → production markup parser / class-scope decisions stay deferred.

## 1. Full search results (branches / PRs / commits)

### MyFajr/TZ branches examined

| Branch                                  | Relevant content                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `main`                                  | Stage 4 TZ; Stage 2 audits; no Palette Schema v2 / Background Schema v1 / Effect Registry |
| `docs/phase-3-visual-system-spec`       | Stage 3 baseline (palette-schema-v1, ADRs 003–006). No v2 / Effect Registry               |
| **`docs/phase-3-effects-builder-spec`** | **Stage 3 Extension — contains the required contracts**                                   |
| `docs/phase-4-rendering-engine-spec`    | Stage 4 TZ location                                                                       |
| `docs/code-visual-contract-1.1`         | No schema v2 / registry                                                                   |

### Documents found on `docs/phase-3-effects-builder-spec`

| Document                                               | Status in file                     | URL                                                                                                                                        |
| ------------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Palette Schema v2.0                                    | **Accepted for Stage 3 Extension** | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/schemas/palette-schema-v2.md                              |
| Background Schema v1.0                                 | **Accepted for Stage 3 Extension** | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/schemas/background-schema-v1.md                           |
| Effect Registry Contract                               | **Accepted**                       | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/schemas/effect-registry-contract.md                       |
| ADR-007 Independent Palette/Background                 | present                            | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/adr/ADR-007-independent-palette-background-systems.md     |
| ADR-008 Extensible Effect Registry                     | present                            | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/adr/ADR-008-extensible-effect-registry.md                 |
| ADR-009 Runtime budget                                 | present                            | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/adr/ADR-009-runtime-budget-and-progressive-enhancement.md |
| Acceptance checklist extension (PBE-01…25)             | 25/25 PASS (docs)                  | https://github.com/MyFajr/TZ/blob/docs/phase-3-effects-builder-spec/docs/phase-3/acceptance-checklist-extension.md                         |
| Fixtures (palette v2, backgrounds, effects, migration) | present                            | under `docs/phase-3/fixtures/` on that branch                                                                                              |

Documents were **not invented**. Status text says “Accepted for Stage 3 Extension” / “Accepted”. Not observed merged to `main`.

### Stage 2 / ADR-002

| Item                              | Status                                                     |
| --------------------------------- | ---------------------------------------------------------- |
| PR #10 (Stage 2 semantic classes) | **open**                                                   |
| ADR-002 markup format             | **PROPOSED**                                               |
| Combination matrix                | 32 ALLOWED / 12 DISALLOWED / 39 CONTEXTUAL / 352 UNDECIDED |

## 2. Interpretation

- The three contracts required by Stage 4 TZ exist and are labelled Accepted on the Stage 3 Extension branch.
- Usable as design-time source of truth; residual risk until owner confirms / merges.
- ADR-002 still open → no production markup parser yet.

## 3. Independent work completed

- [x] Feature branch from Stage 2
- [x] Full branch/PR/document search
- [x] baseline, contract-traceability, WORKLOG, owner-decisions
- [x] No invention of schemas
- [x] main untouched

## 4. Still blocked / deferred

| Item                                    | Reason                             |
| --------------------------------------- | ---------------------------------- |
| Production markup parser & class scopes | ADR-002 PROPOSED                   |
| Claiming Stage 2/3 fully closed         | PR #10 open; Extension not on main |
| Real Desktop/Android runtime            | Not performed                      |

## 5. Next (schema work now unblocked)

1. Reference Extension-branch schemas/fixtures in docs/phase-4
2. Pure TS validators (Palette v2, Background v1, Effect descriptor)
3. Unit tests vs Extension fixtures
4. Render Plan Builder + Palette/Background engines (pure)
5. Adapter scaffolds later
6. Keep check green

## Owner decisions

See `docs/phase-4/owner-decisions.md` (D1–D4).

## 2026-12-02 — Sub-stage 4.1 started (pure validators)

### Owner decisions applied

- D1=A, D2=A, D3=A, D4=A

### Implemented

- `src/core/palette/` — types + `validatePaletteV2`
- `src/core/background/` — types + `validateBackgroundV1`
- `src/core/effects/` — `EffectRegistry`, core provider
- Tests: `tests/palette-validate.test.ts`, `tests/background-validate.test.ts`
- Fixtures copied from Stage 3 Extension branch
- Additional fixture `valid-palette-v2-stage2-ids.json` aligned to Stage-2 registry IDs

### Contract contradiction (NOT resolved autonomously)

**Palette semantic role IDs mismatch**

| Source                                                | IDs                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stage 2 registry (`src/core/semantic-classes/ids.ts`) | st-le, st-fo, st-lt, st-so, st-pr, st-tr, **st-te**, st-mi, st-de, st-fa, st-im, st-no, **st-ac**, st-qt, **st-ar**, **st-ct**, **st-pe**, st-ri, st-co, st-sc, st-ca, st-nu, st-da, st-ex, st-wa, st-qu, st-su, st-rs, st-ev, st-td |
| Extension fixture `valid-palette-v2-minimal.json`     | has **st-df, st-sy, st-ph, st-gr, st-an** instead of st-te, st-ac, st-ar, st-ct, st-pe                                                                                                                                               |

Validator uses Stage-2 registry as source of truth for the 30 IDs (per Stage 4 TZ + D3/Stage 2).  
Published Extension “valid” palette fixture is therefore **rejected** by the validator.  
This is recorded as **BLOCKER-S4-ID-MISMATCH** for owner resolution (update fixture vs update registry — not decided here).

### Still deferred

- Production markup parser (D2=A)
- Obsidian adapters
- Render Plan Builder / engines (next after 4.1 tests green)

## 2026-12-02 — BLOCKER-S4-ID-MISMATCH resolved by owner policy

Owner decision:

1. Stage-2 registry remains source of truth — do not change registry or Stage-2 contract.
2. Do not edit normative TZ Extension fixture.
3. Stage-4 uses its own aligned fixture: `tests/fixtures/palettes/valid-palette-v2-stage2-ids.json`.
4. Extension `valid-palette-v2-minimal.json` is treated as **contract divergence requiring Stage 3 fix**, not as a valid Stage-4 positive fixture.
5. Validator must accept aligned fixture and reject mismatched Extension fixture (covered by tests).

Status: policy applied in code and tests. Awaiting green `npm test` / `npm run check` and commit.

## 2026-12-02 — Sub-stage 4.2 Render Plan Builder

### Implemented

- `src/core/visualization/types.ts` — RenderPlan, capabilities, policy
- `src/core/visualization/build-render-plan.ts` — pure deterministic builder
- `src/core/visualization/index.ts` — public exports
- `tests/render-plan.test.ts` — determinism, independence, unknown IDs, budget, providers, D3 combination policy

### Rules applied

- Palette and Background resolved independently
- UNDECIDED pairs not auto-styled (`isCombinationAutoStyleAllowed`)
- No DOM / Obsidian / HTML / JS in plan
- Unknown semantic IDs and unsupported providers skipped with diagnostics

## 2026-12-02 — Sub-stages 4.3–4.10

### Implemented

- 4.3 Palette Engine (`src/core/palette/engine.ts`)
- 4.4 Background Engine (`src/core/background/engine.ts`)
- 4.5 Effect runtime budget (`src/core/effects/runtime.ts`)
- Stylesheet assembly + style session (`visualization/stylesheet.ts`, `apply.ts`)
- 4.6 Reading View adapter (style injection; no parser)
- 4.7 Live Preview adapter scaffold (no CM6 semantic decorations)
- 4.8 StylingController independent updates + style injector cleanup
- 4.9 Unit tests expanded (`tests/engines-and-session.test.ts`)
- 4.10 Docs: architecture, adapter-contract, testing, security, performance, acceptance-report

### Constraints

- ADR-002 PROPOSED → no production parser / no LP semantic decorations
- Platform runtime Desktop/Android: NOT VERIFIED

## 2026-12-02 — Audit remediation (structural, contrast, lifecycle, adapters)

### Fixed without owner decisions

- 4.3 Structural CSS slots (`structural.ts`) + WCAG contrast module (`contrast.ts`)
- Palette validator pass-through for surfaces/borders/spacing/structural
- 4.4 Background scope spike document + resolveReadingViewStyleRoot
- 4.6 registerMarkdownPostProcessor wiring (style only, no parser)
- 4.7 Live Preview leaf handler + empty CM6 extensions (ADR-002 boundary)
- 4.8 Plugin onload/onunload with controller + clearAllEsdsRoots
- 4.9 Expanded tests: contrast, structural, idempotent inject, immutability contract

### Still blocked / NOT VERIFIED

- ADR-002 production parser & semantic CM6 decorations
- Obsidian Desktop/Android runtime QA
- Stage 3 Extension palette ID mismatch (TZ)
- Real performance measurements

## 2026-12-02 — Targeted Stage 4 contract corrections

- Removed table-cell background declarations; table styling is border-only and semantic text roles remain class-driven.
- Removed blanket `.callout` background override so native Obsidian Callouts retain their own per-type rendering.
- Added targeted regression assertions for table/callout CSS boundaries.
- Completed core background emission for conic/repeating-conic gradients, radial geometry/position, and per-layer opacity (opacity is folded into validated colour stops).
- Added targeted tests for conic primitives, opacity, and malformed-stop rejection.
- Existing green checks were not re-run manually; the branch CI triggered by this commit is the validation for these changes.
- Remaining contract limits: ADR-002 parser/CM6 work remains deferred; the Stage 3 callout visual mapping does not yet specify a concrete per-type JSON token shape; Desktop/Android runtime and real performance measurements remain deferred until full plugin assembly.

## 2026-12-02 — Owner decision: align TZ Stage 3 IDs to the plugin registry

The owner explicitly instructed that only the current 30 IDs already present in the plugin are valid; legacy IDs in TZ are to be discarded. The Stage 3 Extension branch was updated in commit `3f26ecb5358dcda1c16b8386def90830ef7dd0a4`:

- `docs/phase-3/semantic-visual-mapping-v1.md` now maps exactly the approved Stage-2 catalog IDs and meanings.
- `docs/phase-3/fixtures/palettes/valid-palette-v2-minimal.json` now uses only the plugin's current 30 IDs.
- Stage 4's copied Extension fixture and validator test are aligned accordingly.

This supersedes the earlier temporary instruction not to edit the normative Extension fixture. Stage-2 registry and approved catalog remain unchanged.

## 2026-12-02 — Owner clarification for ADR-002 block syntax

The owner clarified that `:::` belongs to flashcard markup, not ESDS. ESDS uses native Obsidian Callouts for block structures. The Stage-2 ADR-002 was updated in commit `b3692a2f1bc6355f914b684a9bf21c7f53d4dba7`: fenced divs removed from the candidate; inline bracketed spans remain PROPOSED. No production parser/CM6 semantic decorations are authorized yet.

## 2026-12-02 — Quality gate result after targeted fixes

CI run #95 on code commit `e872c10d37c9047cec5411b31cc86fdce9bf21cb` completed successfully: install, typecheck, lint, format check, tests, and build all PASS. The subsequent current HEAD `a279c641ad41103ac36ae388f06d90f87683bcd0` changes documentation only; no code changed after the green code commit.

## Addendum 2026-12-08 (post-0.1.3)

- Structural/callout/budget residual closed in code; see Draft PR #28.
- Token-level syntax theme deferred (ADR-011).
- Package version 0.1.3; Android install ZIP on feature branch.

## Addendum 2026-12-08 (post-0.1.3, package verification)

- Package workflow first reached SUCCESS on `676bf23d0178e618a48af8f77873bcc3bcb43411` (run 48075037755): reproducible build, dist inventory, SHA-256 and ZIP entry integrity verified inside the runner; earlier package runs on the P0/P1 commits failed while the ZIP step was skipped and were superseded.
- Quality gate on `676bf23` (run 48075023788): raw Vitest log shows 89 test files / 807 tests passing. Earlier counts (591, 594) are superseded history.
- Evidence ledger rebound to `676bf23`; remaining Gallery findings ADR-018; syntax theme and Callout geometry matrix deferred by ADR-011.


## Cycle 04 status reconciliation — 2026-12-09

Historical entries above describe the state at their original dates. ADR-002
is now ACCEPTED, and ADR-004 (2026-12-07) defines inline scope for all 30
semantic IDs. The previous "ADR-002 proposed" status is superseded.

The owner Callout v1.2 source is available and is normative for the Stage 3
visual contract (SHA-256
`185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`).
The implementation and schema are reconciled in ADR-013 and the Cycle 04 audit.
Callout contrast diagnostics are still PARTIAL because gradient contrast uses
discrete samples rather than a proven continuous minimum.

Obsidian Desktop/Android host runtime remains NOT VERIFIED and owner-waived
for this cycle. Automated CI is the enforced code gate, not host evidence.
