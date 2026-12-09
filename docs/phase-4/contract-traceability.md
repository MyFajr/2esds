# Stage 4 Contract Traceability (updated after full search)

| Area                    | Required source (Stage 4 TZ) | Found?  | Location / Status                                                                                        | Action                   |
| ----------------------- | ---------------------------- | ------- | -------------------------------------------------------------------------------------------------------- | ------------------------ |
| Architecture boundaries | ADR-001, AGENTS.md           | Yes     | 2esds docs + AGENTS.md                                                                                   | Follow                   |
| 30 semantic classes     | Approved catalog + registry  | Yes     | `src/core/semantic-classes/`                                                                             | Use as-is                |
| Markup format           | ADR-002 ACCEPTED             | Partial | ADR-002 **PROPOSED**                                                                                     | No production parser yet |
| Combination matrix      | Stage 2 matrix               | Yes     | `docs/phase-2/combination-matrix.md`                                                                     | UNDECIDED ≠ ALLOWED      |
| Palette Schema          | Palette Schema **v2**        | **Yes** | TZ `docs/phase-3-effects-builder-spec` → `schemas/palette-schema-v2.md` (Accepted for Stage 3 Extension) | Use; confirm with owner  |
| Background Schema       | Background Schema **v1**     | **Yes** | same branch → `schemas/background-schema-v1.md`                                                          | Use; confirm with owner  |
| Effect Registry         | Registry + descriptors       | **Yes** | same branch → `schemas/effect-registry-contract.md` (Accepted) + ADR-008                                 | Use; confirm with owner  |
| Independent systems     | ADR-007                      | Yes     | same branch                                                                                              | Follow                   |
| Runtime budget          | ADR-009                      | Yes     | same branch                                                                                              | Follow                   |
| Adapter / handoff       | stage-4 handoff + extension  | Yes     | Stage 3 branches                                                                                         | Follow                   |
| Theme invariance        | ADR-003                      | Yes     | Stage 3                                                                                                  | Follow                   |
| No note mutation        | Product + Stage 4 TZ         | Yes     | —                                                                                                        | Hard rule                |
| Scoped CSS `--esds-*`   | ADR-005                      | Yes     | Stage 3                                                                                                  | Follow for adapters      |

## Summary

The three previously missing normative schemas **exist** on TZ branch `docs/phase-3-effects-builder-spec` and are labelled Accepted. Gate 4.0 is partially unblocked for pure core work. Owner confirmation (D1) and ADR-002 decision (D2) remain residual gates.


## Cycle 04 reconciliation — 2026-12-09

- Markup decision: ADR-002 ACCEPTED; ADR-004 defines inline scope for all 30
  semantic IDs. Historical PROPOSED references are superseded.
- Callout source: owner v1.2 contract SHA-256
  `185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`.
- Schemas: Palette v2, Background v1 and Callout v1.2 documents exist under
  `schemas/`; Draft 2020-12 meta-validation and full validator parity remain
  PARTIAL.
- Contrast: alpha compositing, accent-independent explicit colors, per-side
  borders and UNKNOWN diagnostics are covered in source; gradient continuous
  minimum remains PARTIAL.
- Host runtime: Desktop/Android NOT VERIFIED; owner-waived for this cycle.


## Cycle 04 F02 source mapping — 2026-12-09

- Underlay: the render plan passes only known Palette page surfaces or a
  layer-free Background base/fallback. Unknown layered backgrounds remain
  UNKNOWN.
- Alpha: solid/alpha/transparent surfaces are composited over known underlays;
  no white/black defaults are substituted.
- Gradient: fallback plus all stop segments receive conservative channel
  bounds over 256 sub-intervals; diagnostics report a guaranteed lower bound
  under sRGB interpolation.
- Foregrounds and UI: title, body, link, icon, separator, per-side border and
  focus-visible colors are checked. Normal text uses 4.5:1, large text 3:1,
  non-text indicators 3:1.
- Unresolved colors or surfaces produce UNKNOWN; no PASS is emitted.
