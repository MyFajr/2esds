# Stage 4 Performance

## Policy

- Layer budget via `maxBackgroundLayers` and `applyEffectBudget`
- Progressive degradation documented in Stage 3 ADR-009
- No fabricated benchmark numbers

## Measurements

| Scenario                 | Status                                    |
| ------------------------ | ----------------------------------------- |
| Render plan build (unit) | Exercised in CI tests only — not profiled |
| Palette switch           | NOT MEASURED                              |
| Background switch        | NOT MEASURED                              |
| Live Preview decorations | N/A (no semantic decorations yet)         |
| Android                  | NOT VERIFIED                              |

Stage 5+ should record Desktop/Android timings against small/medium/large fixtures.
