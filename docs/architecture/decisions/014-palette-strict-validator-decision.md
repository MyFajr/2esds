# ADR-014: Palette Schema strict validation — handwritten typed validator, no JSON-Schema runtime

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/core/palette/validate.ts`, `src/core/palette/token-resolver.ts`
- **Task:** POST_0_1_3 gap closure, unit P0-C (strict Palette Schema Draft 2020-12, end-to-end field preservation)

## Context

The task mandates that the Palette Schema conform to JSON Schema **Draft 2020-12**
semantics: strict typing, closed bags with unknown-key disposition, bounded
numeric ranges, and end-to-end preservation of every accepted field from
`validatePaletteV2` through `buildRenderPlan` into the scoped stylesheet. The
existing validator was permissive: unknown bag keys passed through untouched
into CSS emission (an injection surface), tokens (`$path.to.value`) were not
supported, `schemaVersion` was loosely checked, and `accessibility` /
`paletteEffects` blocks had no disposition chain.

The obvious off-the-shelf option is a JSON-Schema runtime (e.g. Ajv with
2020-12 code generation). That path was evaluated and rejected.

## Decision

1. **Handwritten typed validator** in `src/core/palette/validate.ts` implements
   the Draft 2020-12 subset the palette actually uses. No new runtime
   dependency is added (`AGENTS.md` forbids new dependencies; Ajv 2020-12
   support would additionally require `ajv` + `ajv-formats` and codegen tooling
   in the esbuild pipeline).

2. **Token resolver** (`src/core/palette/token-resolver.ts`): references of the
   form `$path.to.value` resolve inside the palette root only. Guards:
    - cycle detection → `PALETTE_TOKEN_CYCLE` error,
    - depth cap `MAX_TOKEN_DEPTH = 8` → `PALETTE_TOKEN_DEPTH` error,
    - unresolved path → `PALETTE_TOKEN_UNRESOLVED` error.
      Role colors must resolve to a color value or the palette is rejected
      (`PALETTE_ROLE_COLOR_TOKEN`). Bag values resolve tokens, then re-validate
      against the per-section grammar (`NUMERIC_BAG_KEYS`, `COLOR_BAG_KEYS`,
      `STRING_BAG_KEYS` — `fontFamily` accepts only `/^[A-Za-z0-9 _,'"-]{1,80}$/`).

3. **Unknown-key disposition:** unknown keys inside known bags produce
   `PALETTE_BAG_UNKNOWN_KEY` warnings and are **dropped** — they never reach
   CSS emission. This is the strictness upgrade over pass-through.

4. **`schemaVersion` policy:** unknown **major** → `PALETTE_SCHEMA_VERSION`
   error, palette rejected. Compatible **minor** (e.g. `2.1` under a `2.x`
   validator) → accepted with a `PALETTE_SCHEMA_MINOR` warning. Malformed
   versions are rejected.

5. **Metadata-only blocks:** `accessibility` is strictly validated
   (`minContrastBody` / `minContrastLarge` numbers in `[1, 21]`, invalid
   entries dropped with `PALETTE_BAG_VALUE` warnings) and `paletteEffects` is
   retained verbatim. Both are carried end-to-end into `RenderPlan`
   (`plan.accessibility`, `plan.paletteEffects`) with report-only diagnostics
   (`PALETTE_ACCESSIBILITY_METADATA`, `PALETTE_EFFECTS_METADATA`) emitted both
   by the validator and by `buildRenderPlan`, so consumers of the plan alone
   see the same disposition. Neither block maps to CSS in this stage.

## Evidence

- `tests/unit/palette/palette-strict-validation.test.ts` — 16 behavioral tests:
  version policy (3), token resolver (3), role color tokens incl. session CSS
  contains no `$` token (3), strict bags (4), accessibility/paletteEffects
  disposition chain (3).
- Full suite: 81 files / 659 tests passing at the commit that carries this ADR;
  `npm run check:full` green (typecheck, eslint 0 errors, prettier, build).
- Injection probes in the matrix: `code.evil = "x} body{background:url(https://evil)"`
  and `fontFamily = "a;} body{color:red"` are dropped with warnings and absent
  from the validated value.

## Consequences

- Bundle cost is zero: the validator already ships in `src/core`; no Ajv
  runtime (~100 KiB) is added.
- The Draft 2020-12 subset is enforced by behavior, not by a schema document;
  if the owner later supplies a normative JSON Schema file, the handwritten
  validator remains the enforcement point and the schema becomes a
  conformance test fixture.
- Unknown-optional policy is uniform: warn + ignore, never emit to CSS.

## Cycle 04 addendum — canonical schema document

A machine-readable JSON Schema Draft 2020-12 document is checked in at:

`schemas/palette-v2.schema.json`

It is a **conformance contract / documentation fixture**, not a runtime dependency.
Enforcement remains the handwritten validator in `src/core/palette/validate.ts` (this ADR).
Background v1 and Callout v1.2 schema documents may be added under `schemas/` on the same terms.
Ajv is not added to production or test dependencies in this cycle; optional offline Ajv checks can be run by the owner when desired.
