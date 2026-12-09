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
Background v1 and Callout v1.2 schemas were added in Cycle 04 under the same
contract; see the 2026-12-09 supersession below.
Ajv was not added to production or test dependencies in the initial Cycle 04
change. Build/test-time Ajv 2020-12 validation remains a preferred follow-up; it
must not be confused with a runtime dependency.

## Cycle 04 source-first supersession — 2026-12-09

The earlier wording that the handwritten validator implements a Draft 2020-12
subset is not sufficient evidence of JSON Schema conformance. The canonical
schemas are now checked in as separate Palette v2, Background v1 and Callout
v1.2 documents. They are intended to describe the serialized contracts; the
typed runtime validators remain responsible for domain rules, token resolution,
provider policy and safe CSS emission.

The previous statement that a future owner schema may be supplied is
superseded: the owner-provided Callout v1.2 source is available in the active
execution context (SHA-256
`185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`), and
the owner semantic/visual specification is available (SHA-256
`a387f318d184c8550046adfd1a701664d71f83c9c3365ab4a371ee5bb4145513`).

Ajv 2020-12 remains a preferred build/test-time conformance option, not a
runtime dependency. No claim is made that the handwritten validators are
generated from JSON Schema. Until a Draft 2020-12 meta-schema check and a
shared valid/invalid corpus comparison between the schemas and runtime
validators pass in CI, schema/validator conformance remains **PARTIAL**.
No runtime compilation, `eval`, `new Function`, network schema fetch or
dynamic import is authorized.

## Cycle 04 conformance verification — 2026-12-09

The earlier Cycle 04 statement that schema/validator conformance was PARTIAL is superseded for the three canonical documents now under test. Ajv **8.20.0** is installed as an exact-version **devDependency** only; no runtime dependency or generated validator is imported by the plugin.

The conformance suite in `tests/unit/schema-documents.test.ts` now:

- validates Palette v2, Background v1 and Callout v1.2 against Ajv's actual Draft 2020-12 meta-schema;
- compiles all three schemas with the Draft 2020-12 Ajv implementation and registers the Callout schema before compiling Palette's external Callout reference;
- compares schema and typed runtime decisions over valid/invalid fixtures for Palette and Background;
- compares Callout schema decisions with `parseCalloutContract` over valid geometry and invalid alignment/color cases;
- tests that a Palette containing a valid nested Callout style passes both schema and runtime validation.

Ajv is configured with `strictRequired: false` while the remaining strict checks stay enabled. This avoids treating the intentional `not/required` forbidden-field guard for Palette's `background` field as a JSON Schema error: the JSON Schema Draft 2020-12 meta-schema check itself remains enabled and passes. This is an Ajv compile-time strictness exception, not an exemption from the Draft 2020-12 dialect.

The Palette font-family pattern was corrected from an invalid escaped-quote expression to the ECMAScript-compatible form `^[A-Za-z0-9 _,'"-]{1,80}$`, matching the runtime `FONT_FAMILY_RE` in `src/core/palette/bag-grammar.ts`.

Evidence on exact product SHA `d9576dab3c6dbba81c7b186e6eddf347d251d7e5`:

- CI [48278101775](https://github.com/MyFajr/2esds/actions/runs/48278101775): SUCCESS — 96 test files / 914 tests; Typecheck, Lint, Format, Test, Build and Validate all completed.
- Package [48278117853](https://github.com/MyFajr/2esds/actions/runs/48278117853): SUCCESS — fresh production build, package inventory, reproducibility, SHA-256 and ZIP integrity completed.
- `ajv` is in `devDependencies` only (`8.20.0`); the runtime dependencies list has no Ajv.
- The production `dist/2esds/main.js` remains the previously verified blob `72f2e17c9e9ea40312e0f4fbc9ece5b02d99176f`; no Ajv reference is present in that bundle.

**Disposition:** Draft 2020-12 meta-schema and schema/runtime fixture conformance for the three current visual payload schemas is VERIFIED on the cited SHA. This does not claim that every possible domain rule is expressible in JSON Schema; token resolution, color canonicalization, effect budgets and provider policy remain typed runtime/domain validation. Any separate package-manifest or library-storage schema requirements still require explicit source-to-schema traceability before the broader F06 finding can be closed.
