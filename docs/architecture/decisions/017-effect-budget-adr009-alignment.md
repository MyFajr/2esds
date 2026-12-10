# ADR-017: Effect budget aligned with ADR-007/008/009 — measurable units and device-class defaults

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/core/effects/runtime.ts`, `src/core/effects/index.ts`, `src/core/visualization/build-render-plan.ts`
- **Task:** POST_0_1_3 gap closure, unit P1-E (background effect budget per ADR-007/008/009)

## Context

ADR-009 requires the runtime budget to be expressed in **measurable units**
(estimated layer cost, stop count, blend complexity, device class) with
deterministic progressive simplification and device-class-dependent default
budgets over the same composition data. The existing budget used effect-type
cost plus layer count only; stop counts and blend complexity were invisible to
the budget, and device-class defaults were not materialized.

## Decision

1. **Measurable units extended**: `BudgetableLayer` gains `stopCount` and
   `blendMode`. `estimateLayerCost` adds:
    - stop-count units: `+min(4, floor((stops - 2) / 4))` for gradients with
      more than 2 stops;
    - blend-complexity units: `+1` for any declared blend mode other than
      `normal`.
2. **Device-class default budgets** (`DEVICE_EFFECT_BUDGETS`): desktop keeps
   `DEFAULT_EFFECT_BUDGET` (8 layers / 24 cost units); Android is stricter
   (5 layers / 16 cost units). The same composition data renders a different
   subset; the composition object is never mutated. Adapter capabilities
   (`maxBackgroundLayers`) remain the primary per-adapter knob, matching the
   existing plan pipeline.
3. **Deterministic progressive simplification** (unchanged semantics,
   now unit-aware): drop below `minPriority` first, then lowest-priority-first
   (order as tiebreak) while over `maxCostUnits`; `maxLayers` caps the kept
   set. All drops surface as `PLAN_LAYER_BUDGET` diagnostics.
4. **Fallback preservation** (ADR-009 §5): when budget drops render layers to
   zero (or any subset), `buildBackgroundCssVariables` still emits the
   mandatory solid fallback as `--esds-bg-fallback` plus a fallback
   `linear-gradient` pair, keeping the canvas renderable and text readable.
5. **Independence preserved** (ADR-007): budgeting operates only on the
   background composition; palette data is untouched by any of it.

## Evidence

- `tests/unit/effects/budget-adr009.test.ts` — 7 tests: stop-count and blend
  units raise cost; blend unit alone flips a budget outcome (identical
  composition, one `overlay` blend → a layer is dropped); deterministic
  lowest-priority-first drop with order tiebreak; fallback remains present
  after budget collapse; Android subset stricter than desktop on the same
  composition while the composition data is unchanged.
- Full suite at this commit: 85 files / 702 tests passing; `npm run check:full`
  green.

## Consequences

- High-stop gradients and blended layers now consume budget honestly,
  matching real Android paint costs more closely.
- Device classes are a data-driven switch (`DEVICE_EFFECT_BUDGETS`), not a
  schema change; no new dependency, no schema modification.
