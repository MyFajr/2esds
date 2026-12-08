# ADR-016: Real WCAG contrast pipeline — alpha compositing, per-role surfaces, worst-case bounds

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/core/palette/contrast.ts`, `src/core/visualization/build-render-plan.ts`
- **Task:** POST_0_1_3 gap closure, unit P0-E (real WCAG contrast pipeline)

## Context

The previous audit compared raw hex strings with a hard-coded `#1a1a1a`
fallback background when a palette defined no surface. Translucent colours
were measured against uncomposited hex values, per-role surfaces were ignored,
and an invented background produced misleading concrete ratios for palettes
that never declared one.

## Decision

1. **Alpha compositing before measurement.** Foreground and surface are
   parsed with the canonical RGBA model (`parseColorToRgba`); translucent
   foregrounds are composited onto the surface with `compositeOver` before
   the WCAG ratio is computed.
2. **Worst-case page bounds for translucent surfaces.** A surface with
   alpha < 1 is composited over white and over black page bounds; the
   reported ratio is the minimum across candidates. Transparent/unknown
   surfaces therefore cannot produce optimistic ratios.
3. **Per-role surfaces.** A role's own `surface` overrides the palette
   default; otherwise `surfaces.default`, then `surfaces.background`.
4. **No invented background.** The `#1a1a1a` fallback is removed. When no
   parseable surface exists the audit emits `level: "unknown"` issues with
   `ratio: null` — a role never PASSES without a concrete surface. The plan
   diagnostic wording distinguishes unknown from measured failures.
5. **Large-text handling.** `largeText: true` passes at ≥ 3:1 (WCAG AA
   large-text criterion); normal text requires ≥ 4.5:1.

## Evidence

- `tests/unit/palette/contrast-pipeline.test.ts` — 9 tests: compositing math
  (rgba(0,0,0,0.5) → 3.95:1 over white, 1:1 over black; translucent white
  surface worst case 5.32:1 for black text), per-role surface selection,
  large-text pass at 3:1, unknown-surface and unparseable-colour refusal,
  plan integration (30 `PLAN_CONTRAST_AA` unknown diagnostics without
  surfaces, concrete ratios with surfaces, no `#1a1a1a` anywhere).
- Full suite at this commit: 83 files / 682 tests passing; `npm run check:full`
  green.

## Consequences

- Callout gradients keep their dedicated worst-case audit
  (`callout-contrast.ts`, ADR-013); semantic roles use opaque or
  alpha-composited solid surfaces per the Palette Schema grammar.
- Palettes without declared surfaces now surface honest "unknown" diagnostics
  instead of fabricated ratios.
