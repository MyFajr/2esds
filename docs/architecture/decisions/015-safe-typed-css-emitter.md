# ADR-015: Safe typed CSS emitter — property grammars, structured shadows/gradients, final charset gate

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/core/visualization/css-emit.ts` (new), `src/core/palette/bag-grammar.ts` (new), `engine.ts`, `structural.ts`, `stylesheet.ts`, `background/engine.ts`
- **Task:** POST_0_1_3 gap closure, unit P0-D (safe typed CSS emitter)

## Context

Palette values reach CSS through several emission points: semantic role
variables (`engine.ts`), structural variables (`structural.ts`), background
variables and blend modes (`background/engine.ts`), and the variable-rule
assembly (`cssVariablesToRule`). Before P0-D these points trusted the
validation layer: any string that survived into a plan was interpolated
directly into declarations. Defense-in-depth was absent, and the per-field
ranges existed only inside the validator, where emitters could drift from
them.

## Decision

1. **`src/core/visualization/css-emit.ts`** is the single emission gateway.
   Property-specific grammars:
    - `emitColorValue` — `#RGB/#RRGGBB/#RRGGBBAA` or `rgba()/rgb()` only; no
      keywords, no `var()`, no tokens, no `url()`, length-capped.
    - `emitPxLength` / `emitUnitlessNumber` — finite numbers inside closed
      ranges; `NaN`/`±Infinity`/out-of-range are rejected, never clamped.
    - `emitFontFamily` — plain font-name charset, same grammar as validation.
    - `emitIdentifier` — palette/background IDs
      (`[A-Za-z0-9][A-Za-z0-9._-]{0,79}`).
    - `emitStructuredShadow` / `emitStructuredLinearGradient` — structured
      objects only; raw shadow/gradient strings are rejected by design.
    - `emitBlendMode` — closed CSS blend-mode enum.
    - `sanitizeScopeSelector` — hostile scope selectors fall back to
      `.esds-root`.
2. **Shared grammar tables** (`src/core/palette/bag-grammar.ts`) are consumed
   by both the validator and the emitters, so accepted ranges cannot drift.
3. **Final gates**: `cssVariablesToRule` drops any declaration whose variable
   name fails `CSS_VARIABLE_NAME_RE` (`^--[A-Za-z0-9-]{2,64}$`) or whose value
   contains `;{}@\<>`, `url(`, `javascript:`, `expression(`, `@import`,
   `data:` (charset gate `isSafeDeclarationValue`).
4. **Variable names from code constants** — every emitted name is a
   `--esds-*` literal in source; the name gate enforces this at the seam.

## Evidence

- `tests/unit/visualization/css-emit-security.test.ts` — 14 tests covering the
  required attack matrix (`;`, `{`, `}`, `!important`, `url()`, `data:`,
  `@import`, nested `var()`, `<script>`, `javascript:`, `expression(`,
  prototype keys `__proto__`/`constructor`, `NaN`/`Infinity`/precision-losing
  numbers, negative/extreme sizes, unknown enums, unresolved `$tokens`,
  hostile `scopeSelector` and `paletteId`) on every CSS-bound field, at both
  grammar and end-to-end session level.
- Full suite at this commit: 82 files / 673 tests passing; `npm run check:full`
  green.

## Consequences

- Unknown-optional palette data can no longer reach CSS even if upstream
  validation regresses — emission is independently safe.
- Values that fail emission grammars are dropped silently by design
  (validators already reported them upstream); no partial declarations are
  emitted.
