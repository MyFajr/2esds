# Stage 4 Contract Traceability

| Area | Required source (Stage 4 TZ) | Found? | Location / Status | Action |
|------|------------------------------|--------|-------------------|--------|
| Architecture boundaries | ADR-001, AGENTS.md | Yes | docs/architecture, AGENTS.md | Follow |
| 30 semantic classes | Approved catalog + registry | Yes | src/core/semantic-classes/, docs/phase-2/semantic-catalog.md | Use as-is |
| Markup format | ADR-002 ACCEPTED | Partial | ADR-002 PROPOSED | Do not fix parser/scopes |
| Combination matrix | Stage 2 matrix | Yes | docs/phase-2/combination-matrix.md | UNDECIDED ≠ ALLOWED |
| Palette Schema | Palette Schema **v2** | **No** | Only palette-schema-v1.md in Stage 3 | BLOCKED |
| Background Schema | Background Schema **v1** | **No** | Only constraints + ADR-004 | BLOCKED |
| Effect Registry | Registry + descriptors | **No** | Absent | BLOCKED |
| Adapter contract | stage-4-adapter-contract.md | Yes | TZ docs/phase-3/stage-4-adapter-contract.md | Informative |
| Theme invariance | ADR-003 / owner decision | Yes | Stage 3 ADR-003 | Follow |
| Four layers (1–4) | Stage 3 / ADR-004 | Yes | Stage 3 | Follow when schema available |
| No note mutation | Product + Stage 4 TZ | Yes | — | Hard rule |
| Scoped CSS `--esds-*` | Stage 3 ADR-005 | Yes | — | Follow when implementing adapters |

## Summary

Schema-dependent Stage 4 implementation cannot start without owner action on the three missing normative artifacts (or an explicit decision that Stage 3 v1 artifacts supersede the v2/v1 names in the Stage 4 TZ).