# ADR-013: Callout v1.2 typed contract — JSON names, fold ownership, scope

**Status:** Accepted
**Date:** 2026-12-08

## Context

Task §4 P0-A requires the full typed Callout v1.2 contract: independent roles
(accent, overall surface, body, title, icon, border, links/interactive),
optional header/content surfaces with separator, border none/all/logical sides
with width/style/color/opacity, radius with independent corners,
transparent/solid/alpha/gradient surfaces with mandatory solid fallback,
structured shadows/glow only, typography/spacing, icon hide/show + color/size/
opacity + validated built-in Lucide ID replacement, nested multi-level,
collapsed, focus-visible/hover, RTL logical sides, narrow width, wrapping,
reduced motion, contrast diagnostics, and previews for all 12 families.

The owner's spec file `2ESDSCallout_спец_согласов_v1.2(1).md` (SHA-256
`1857936...`) was **not found** in `MyFajr/TZ` (main or any branch) at the time
of implementation (see ADR-012 for the same conflict). The governing task §4
P0-A list is the normative source.

The task explicitly states the conceptual groups (`calloutTypes`,
`calloutShape`, `calloutHeader`, `calloutContent`, `calloutIcon`,
`calloutEffects`, `calloutSpacing`, `calloutStates`) are NOT approved JSON
field names and that exact JSON names must be fixed by a separate ADR.

## Decision

### JSON field names (fixed by this ADR)

The palette `callouts` branch is:

```
callouts:
  defaults:  CalloutFamilyStyle      # applied to all 12 families
  families:  { [familyOrAlias]: CalloutFamilyStyle }
  <flat familyOrAlias>: CalloutFamilyStyle   # legacy flat form, still accepted
```

`CalloutFamilyStyle` (partial overrides; unset fields fall back to `defaults`
and then to renderer defaults):

| Field            | Shape                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `color`          | accent color string (palette grammar)                                                                                          |
| `surface`        | `Surface`                                                                                                                      |
| `headerSurface`  | `Surface`                                                                                                                      |
| `contentSurface` | `Surface`                                                                                                                      |
| `separatorColor` | color string (header/content separator)                                                                                        |
| `titleColor`     | color string                                                                                                                   |
| `bodyColor`      | color string                                                                                                                   |
| `linkColor`      | color string                                                                                                                   |
| `icon`           | `{ hidden?, color?, sizePx?, opacity?, lucideId? }`                                                                            |
| `border`         | `{ mode?: "none"\|"all"\|"logical", widthPx?, style?: "solid"\|"dashed"\|"dotted"\|"double", color?, opacity?, start?, end? }` |
| `radius`         | `{ px?, topLeftPx?, topRightPx?, bottomRightPx?, bottomLeftPx? }`                                                              |
| `shadow`         | `{ offsetX?, offsetY?, blurPx?, spreadPx?, color?, inset? }`                                                                   |
| `glow`           | `{ blurPx?, color?, opacity? }`                                                                                                |
| `typography`     | `{ titleWeight?, titleSizePx?, bodySizePx? }`                                                                                  |
| `spacing`        | `{ paddingXPx?, paddingYPx?, titleGapPx?, contentTopGapPx? }`                                                                  |

`Surface` is a discriminated union:

```
{ type: "transparent" }
{ type: "solid",    color }
{ type: "alpha",    color, alpha }                                  // alpha ∈ [0,1]
{ type: "gradient", angleDeg, stops: [{ color, positionPct? }], fallback }  // ≥2 stops; fallback is mandatory
```

Notes:

- Family/alias keys are matched **case-insensitively** and normalized to the 12
  canonical families; unknown keys produce `CALLOUT_UNKNOWN_FAMILY` warnings
  and are ignored (never emitted, never forced to `note`).
- The data attribute selector is emitted with the CSS Selectors L4
  case-insensitive flag: `[data-callout="note" i]`.
- Icon replacement accepts only built-in Lucide IDs from the fixed allowlist
  (`callout-icons.ts`), emitted as `--callout-icon:<id>`. HTML/SVG from palette
  data is never accepted (`CALLOUT_INVALID_LUCIDE_ID`).
- All numeric fields have closed ranges enforced at parse time; invalid values
  produce warnings and are ignored — raw CSS can never flow from palette data
  into the stylesheet.

### Fold / collapsed state ownership

The previous duplicate rule `.callout.is-collapsed .callout-content{display:none}`
is **removed**. Native fold visibility, animation and accessibility are owned
by the host app.css; restating the rule duplicates host behavior and risks
diverging from the host's fold contract. 2ESDS emits no `is-collapsed` rules at
all. Behavioral tests assert the absence.

### Reduced motion

No `transition`/`animation`/`@keyframes` declarations are emitted by callout
CSS, so the existing global `@media (prefers-reduced-motion: reduce)` rule in
the structural stylesheet remains authoritative. Tests assert the absence.

### Diagnostics

`parseCalloutContract` produces `CALLOUT_*` warning diagnostics; WCAG contrast
(`computeCalloutContrastDiagnostics`) produces `CALLOUT_CONTRAST_LOW` warnings
using alpha compositing over white/black page bounds (worst case) and the
4.5/3 thresholds. Transparent surfaces are not provable and never count as a
PASS. All diagnostics are surfaced in `RenderPlan.diagnostics`.

## Consequences

- `buildCalloutStyles` delegates to `callout-render.ts`; `callout-styles.ts`
  keeps the family/alias table, color resolution helpers and host-format
  decision (ADR-012).
- Previews for all 12 families are provided by `callout-preview.ts` (deterministic
  markup; consumed by Gallery previews in P1-D).
- If the owner's v1.2 spec reappears with different JSON names, this ADR must
  be amended and the contract mapped before any behavioral change.

## Cycle 04 addendum (2026-12-08)

Extended geometry fields added to close residual F01 gaps from the owner Callout v1.2 source:

- `typography.titleAlign`: `"start" | "center" | "end"`
- `typography.bodyLineHeight`: unitless number in [1.0, 2.5]
- `spacing.headerPaddingYPx`, `spacing.contentPaddingYPx`, `spacing.marginBlockPx`

Parser validates strictly; invalid values produce warnings and are ignored. CSS emission is
updated in `callout-render.ts`. Unit tests are in `callout-v12-contract.test.ts`.

Further per-side border, density presets and nested-depth visual tokens remain open for subsequent READY units.

## Cycle 04 F13 documentation correction

The earlier claim that the owner Callout source file was unavailable is **superseded**.
The primary Callout v1.2 source (SHA-256
`185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`) is the
normative reference.
ADR-011 remains limited to syntax-token highlighting and must not be cited as a
Callout geometry deferral.


## Cycle 04 independent source reconciliation — 2026-12-09

The original Context statement that the owner Callout v1.2 file was unavailable
is superseded by the dated Cycle 04 correction above. The exact owner source
is present and its SHA-256 is
`185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`.
It must be treated as the normative Stage 3 visual contract, with implementation
remaining in the approved later stages.

The earlier addendum's statement that per-side borders, density and nested depth
remained open is also superseded by the current contract and renderer:
`border.mode: sides`, independent side objects, `density`, and nested-depth rules
are present in the implementation at the current Cycle 04 line. This
does not by itself prove every acceptance criterion: contrast diagnostics
still have a separate PARTIAL finding recorded in the Cycle 04 audit matrix.

The canonical Callout schema now uses reusable `$defs` for the surface
discriminated union, family style, border-side shape, typography, spacing and
effect fields. Schema-to-runtime conformance and Draft 2020-12 meta-validation
remain separate acceptance checks; this ADR does not claim those checks have
passed merely because the schema file exists.


## Cycle 04 F01 geometry completion — 2026-12-09

The owner requirements for section padding and bounded width are now mapped to
explicit typed fields and schema keys:

- `spacing.headerPaddingXPx` and `spacing.headerPaddingYPx` control the title
  row independently.
- `spacing.contentPaddingXPx` and `spacing.contentPaddingYPx` control the
  body independently.
- `layout.maxWidthPx` is optional (120–2000 px); width remains available by
  default. `layout.align` accepts logical `start`, `center`, or `end`.
  The renderer keeps `width:100%`, `max-width:100%` and logical margins so
  narrow viewports do not overflow.

The parser, JSON Schema and renderer share these exact keys. Partial nested
family overrides now merge into defaults (including per-side border objects,
spacing, typography, icon, radius, shadow, glow and layout) rather than
replacing the entire nested object.

Nested callouts no longer lower opacity on the whole subtree, which previously
reduced text contrast. Depth is distinguished by scoped border/outline rules
without changing text opacity. Interactive descendants receive scoped
`:focus-visible` outlines; links receive a visible hover underline. No
transition or animation is introduced, preserving the reduced-motion contract.


## Cycle 04 F02 contrast reconciliation — 2026-12-09

Contrast diagnostics now use actual known page surfaces supplied by the render
plan: explicit Palette `surfaces.default/background`, or Background
`baseColor/fallback.color` only when the Background has no composition layers.
A layered Background whose final surface cannot be resolved is UNKNOWN. The
implementation no longer assumes arbitrary white/black page bounds.

Solid and alpha surfaces are composited over those supplied page surfaces.
Transparent/alpha surfaces without a known underlay are UNKNOWN, never PASS.
Gradient fallback and every stop segment are included. Each segment is bounded
over 256 sub-intervals using monotonic RGB-channel bounds; the reported contrast
is a conservative lower bound, not a sampled estimate or an exact minimum.
The bound may warn conservatively, but cannot create a false PASS under the
declared sRGB interpolation model.

Diagnostics cover title/body/link text, visible icon color, separators,
per-side borders against both outside and inside adjacent surfaces, and
focus-visible indicators. Text thresholds are 4.5:1 for normal text and 3:1
for large text; non-text indicators use 3:1. Missing foreground or surface
information produces UNKNOWN.
