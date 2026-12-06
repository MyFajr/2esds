# Stage 4 Architecture — Rendering Engine

## Layers

```
src/core/palette      — Schema v2 validate + CSS variable engine
src/core/background   — Schema v1 validate + background CSS engine
src/core/effects      — EffectRegistry + budget runtime
src/core/visualization— RenderPlan builder, stylesheet assembly, style session
src/features/styling  — StylingController (independent palette/background updates)
src/platform/obsidian — Reading View / Live Preview adapters + style injector
```

Dependency direction: `platform → features → core`. Core has no Obsidian/DOM imports.

## Data flow

1. Unknown JSON → `validatePaletteV2` / `validateBackgroundV1`
2. Validated models + capabilities → `buildRenderPlan`
3. Plan → `buildScopedStylesheet` (`--esds-*` variables + scoped rules)
4. `StylingController` holds session; `setPalette` / `setBackground` independent
5. Adapters inject stylesheet into owned root (`.esds-root`)

## Explicit non-goals (Stage 4)

- Production markup parser (ADR-002 PROPOSED)
- Palette/background library UI and storage
- CM6 semantic decorations (awaiting markup contract)
- Claiming Android/Desktop runtime verification without real devices
