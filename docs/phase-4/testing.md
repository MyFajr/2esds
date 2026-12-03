# Stage 4 Testing

## Automated (CI)

- Unit: palette/background validators, EffectRegistry, render plan, engines, session, controller, style injector mock
- Gate: `npm run check` (typecheck, lint, format, test, build)

## Fixture policy

- Positive palette fixture for Stage 4: `tests/fixtures/palettes/valid-palette-v2-stage2-ids.json` (Stage-2 IDs)
- Extension `valid-palette-v2-minimal.json` treated as contract divergence (rejected)
- Background / effect fixtures from Stage 3 Extension branch

## Platform matrix

| Platform | Reading View | Live Preview | Source mode  |
| -------- | ------------ | ------------ | ------------ |
| Desktop  | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |
| Android  | NOT VERIFIED | NOT VERIFIED | NOT VERIFIED |

Runtime Obsidian verification was not performed in Stage 4 automation.
