# ADR-020: Palette field traceability matrix — every accepted field proven end-to-end

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/core/palette/{validate,bag-grammar,structural,engine}.ts`, `src/core/visualization/{build-render-plan,stylesheet,css-emit,callout-styles}.ts`, `tests/unit/palette/traceability-matrix.test.ts`
- **Task:** POST_0_1_3 gap closure, unit P1-B (prove use of every palette token and all semantic roles)

## Context

P1-B requires, for every accepted palette field, a traceability chain
`palette field → validator → normalized model → RenderPlan → emitted CSS →
adapter selector/consumer → test`, with each field in exactly one of three
dispositions: **implemented + tested**, **deliberately unsupported with a
visible warning/diagnostic**, or **deprecated with an explicit migration ADR**.
The 30-ID + st-fo/st-lt fixture half of P1-B is covered by ADR-019.

Before this ADR, three emitted variables had no consumer rule in the scoped
stylesheet — exactly the "silently dropped" case the task forbids:

- `typography.bodyWeight` → `--esds-type-body-weight` (emitted, never used);
- `surfaces.default` / `surfaces.background` → `--esds-surface-default` (emitted, never used);
- `borders.radius` → `--esds-border-radius` (emitted, never used).

## Decision

### 1. Generated, grammar-derived traceability test

`tests/unit/palette/traceability-matrix.test.ts` derives the field inventory
from the shared closed grammar (`NUMERIC_BAG_KEYS`, `COLOR_BAG_KEYS`,
`STRING_BAG_KEYS` in `bag-grammar.ts`) plus the 30-ID semantic role contract,
and requires an explicit disposition entry for every key. Adding a grammar key
without an emitter/consumer disposition now fails the suite. The test builds a
maximal palette containing **every** accepted field, runs it through
`validatePaletteV2 → buildRenderPlan → buildScopedStylesheet`, and asserts per
field: the CSS variable is declared **and** consumed by a scoped rule.

### 2. Orphaned variables now consumed (implemented + tested)

All consumption stays under the ESDS-owned `.esds-root` scope with
inherit/transparent/0 fallbacks, so nothing changes when a palette does not
set the token:

- `typography.bodyWeight` → `--esds-type-body-weight` consumed by
  `.esds-root p{font-weight:var(--esds-type-body-weight,inherit)}`.
- `surfaces.default` (fallback `surfaces.background`) →
  `--esds-surface-default` consumed by
  `.esds-root{background-color:var(--esds-surface-default,transparent)}`.
- `borders.radius` → `--esds-border-radius` consumed by
  `.esds-root pre{border-radius:…}` and
  `.esds-root blockquote{border-radius:…}`.

### 3. Full disposition table

Legend: **V** = validator gate, **M** = normalized model, **P** = RenderPlan,
**C** = emitted CSS variable, **S** = scoped consumer selector.

| Field                                                                                                     | V                                                  | M                | P                                      | C                                                           | S                                              | Disposition                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ---------------- | -------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion` "2.0"                                                                                     | major≠2 reject, minor≠0 warn                       | —                | —                                      | —                                                           | —                                              | implemented + tested (version gate)                                                                                                                                     |
| `type` "esds-palette"                                                                                     | reject otherwise                                   | —                | —                                      | —                                                           | —                                              | implemented + tested (gate)                                                                                                                                             |
| `id`                                                                                                      | non-empty string                                   | required         | `paletteId`                            | `--esds-palette-id`                                         | marker variable (inspection/diagnostic)        | implemented + tested                                                                                                                                                    |
| `name`, `paletteVersion`                                                                                  | non-empty strings                                  | required         | — (identity)                           | —                                                           | —                                              | implemented + tested (gate; identity metadata, intentionally not CSS)                                                                                                   |
| `description`, `author`, `metadata`                                                                       | type-checked, retained                             | retained         | —                                      | —                                                           | —                                              | implemented + tested (validator retention; not CSS-bound by design)                                                                                                     |
| `semanticRoles` — exactly 30 IDs                                                                          | extra/missing → error                              | normalized roles | `semanticStyles`                       | `--esds-role-<id>-color/weight/size/surface/accent`         | `.esds-root .<id>`                             | implemented + tested (all 30, all 5 subfields)                                                                                                                          |
| `semanticRoles.<id>.color`                                                                                | format/forbidden-grammar/token-resolution gates    | resolved color   | entry.color                            | `--esds-role-<id>-color`                                    | `.esds-root .<id>{color:…}`                    | implemented + tested                                                                                                                                                    |
| `.weight` (0,1000]                                                                                        | warn+skip otherwise                                | kept             | entry.weight                           | `--esds-role-<id>-weight`                                   | `font-weight:…`                                | implemented + tested                                                                                                                                                    |
| `.size` (0,200]                                                                                           | warn+skip otherwise                                | kept             | entry.size                             | `--esds-role-<id>-size`                                     | `font-size:…`                                  | implemented + tested                                                                                                                                                    |
| `.surface`                                                                                                | color grammar                                      | kept             | entry.surface                          | `--esds-role-<id>-surface`                                  | `background-color:…`                           | implemented + tested                                                                                                                                                    |
| `.accent`                                                                                                 | color grammar                                      | kept             | entry.accent                           | `--esds-role-<id>-accent`                                   | `box-shadow:inset 3px 0 0 0 …`                 | implemented + tested                                                                                                                                                    |
| `typography.*` (bodySize, titleSize, bodyWeight, headingWeight, bodyLineHeight/lineHeight, h1Size…h6Size) | closed ranges                                      | bag              | `plan.typography`                      | `--esds-type-*`, `--esds-heading-hN-size`                   | `p`, `h1…h6`                                   | implemented + tested                                                                                                                                                    |
| `surfaces.default/background`                                                                             | color grammar                                      | bag              | `plan.surfaces`                        | `--esds-surface-default`                                    | `.esds-root{background-color:…}`               | implemented + tested (was orphaned; fixed here)                                                                                                                         |
| `surfaces.code`                                                                                           | color grammar                                      | bag              | `plan.surfaces`                        | fallback into `--esds-code-bg`                              | `code`, `pre`                                  | implemented + tested (fallback-only)                                                                                                                                    |
| `borders.color/default/radius`                                                                            | color grammar / closed range                       | bag              | `plan.borders`                         | `--esds-border-color`, `--esds-border-radius`               | `table`, `th`, `td`, `hr`, `blockquote`, `pre` | implemented + tested (radius was orphaned; fixed here)                                                                                                                  |
| `spacing.block`                                                                                           | closed range                                       | bag              | `plan.spacing`                         | `--esds-space-block`                                        | `ul`, `ol`, task lists                         | implemented + tested                                                                                                                                                    |
| `structural.h1Size…h6Size`                                                                                | closed ranges                                      | bag              | `plan.structural`                      | `--esds-heading-hN-size`                                    | `h1…h6`                                        | implemented + tested                                                                                                                                                    |
| `structural.codeBackground/codeColor`                                                                     | color grammar                                      | bag              | `plan.structural`                      | fallback into `--esds-code-bg/-fg`                          | `code`, `pre`                                  | implemented + tested (fallback-only)                                                                                                                                    |
| `structural.linkColor/blockquoteBorder`                                                                   | color grammar                                      | bag              | `plan.structural`                      | `--esds-link-color`, `--esds-blockquote-border`             | `a`, `blockquote`                              | implemented + tested                                                                                                                                                    |
| `code.background/color/fontFamily`                                                                        | color grammar / font grammar                       | bag              | `plan.code`                            | `--esds-code-bg/-fg/-font`                                  | `code`, `pre`                                  | implemented + tested                                                                                                                                                    |
| `mermaid.background/backgroundColor/color/foreground`                                                     | color grammar                                      | bag              | `plan.mermaid`                         | `--esds-mermaid-bg/-fg`                                     | `.mermaid` chrome only                         | implemented + tested                                                                                                                                                    |
| `callouts`                                                                                                | Callout v1.2 contract (ADR-013/014)                | contract         | `plan.callouts` + contrast diagnostics | `--callout-color` via version-adaptive serializer (ADR-012) | 12 families + aliases                          | implemented + tested                                                                                                                                                    |
| `accessibility.minContrastBody/minContrastLarge`                                                          | range [1,21]                                       | retained         | `plan.accessibility`                   | — (no CSS)                                                  | —                                              | **deliberately unsupported**: visible warning `PALETTE_ACCESSIBILITY_METADATA`, `report-only`                                                                           |
| `paletteEffects`                                                                                          | object retained                                    | retained         | `plan.paletteEffects`                  | — (no CSS)                                                  | —                                              | **deliberately unsupported**: visible warning `PALETTE_EFFECTS_METADATA`, `report-only` (Background effects live in the independent Background branch, ADR-007/009/017) |
| `background`, `backgroundId`                                                                              | **rejected**, error `PALETTE_FORBIDDEN_BACKGROUND` | —                | —                                      | —                                                           | —                                              | deliberately unsupported in Palette (independent Background system)                                                                                                     |
| unknown bag keys                                                                                          | warning `PALETTE_BAG_UNKNOWN_KEY`, dropped         | filtered out     | absent                                 | never emitted                                               | —                                              | implemented + tested (never reach CSS)                                                                                                                                  |
| unknown semantic IDs                                                                                      | error `PALETTE_ROLES_UNKNOWN_ID`                   | —                | —                                      | —                                                           | —                                              | implemented + tested                                                                                                                                                    |

### 4. Semantic role verification (P1-B second half)

Covered by ADR-019: all 30 IDs decorate in Reading View and Live Preview with
st-fo / single-character st-lt fixtures; inline-only scope (ADR-004) asserted
at the registry level. The matrix test additionally proves the CSS side:
every ID's five role subfields are emitted and consumed by the scoped
`.esds-root .<id>` rule.

## Evidence

- `npx vitest run tests/unit/palette/traceability-matrix.test.ts` — 46 tests
  (3 grammar-drift guards, 36 per-field CSS+consumer assertions over all bag
  keys, semantic role subfields for 30 IDs, metadata diagnostics, forbidden
  background, unknown-key drop).
- Full suite and `npm run check:full` pass on the commit carrying this ADR.

## Consequences

- No palette field can be added to the closed grammar without an explicit,
  tested disposition; no emitted variable can lose its last consumer
  unnoticed.
- The three previously orphaned variables are now behaviorally consumed
  under the ESDS scope with no-op fallbacks.
- `accessibility` / `paletteEffects` remain explicitly report-only with
  visible diagnostics, matching the disposition contract.
