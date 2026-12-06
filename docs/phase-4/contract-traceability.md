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
