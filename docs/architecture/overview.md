# Architecture overview

## Style

**Feature-oriented modular monolith.**

One Obsidian plugin, one repository, one build. Code is organised into clear layers and vertical feature modules so that defects stay local and features can evolve independently.

## Layers and dependency direction

```
main.ts
  └── app/                    (lifecycle + composition root)
        ├── features/         (vertical modules, when implemented)
        │     └── application use-cases
        ├── core/             (pure types, contracts, rules)
        ├── platform/obsidian (Obsidian adapters)
        └── infrastructure/   (storage and other external I/O)
```

Allowed:

- `main → app → features → core`
- `app → platform / infrastructure` (implements core contracts)

Forbidden:

- Obsidian / DOM / UI imports inside `core`
- UI controlling low-level storage directly
- Circular imports
- Global service locators

## Current structure (Phase 1 + Stage 2 semantic domain)

```
src/
  main.ts                       # thin entry point (re-exports the plugin class)
  app/
    lifecycle/
      plugin.ts                 # ESDSPlugin extends Plugin
  core/
    semantic-classes/           # Stage 2: semantic catalog, pure domain logic
      ids.ts                    # the 30 approved st-* IDs (single executable source)
      groups.ts                 # the five approved groups (6/8/4/5/7)
      registry.ts               # the 30 class definitions
      rules.ts                  # combination rules (matrix PROPOSED, all UNDECIDED)
      validation.ts             # pure validators with stable diagnostic codes
      types.ts                  # public domain types
      index.ts                  # public API of the domain module
```

The semantic domain is pure TypeScript: no Obsidian API, DOM, palette, color or CSS imports (see AGENTS.md). The way a semantic ID is written in a note is an open decision: [ADR-002](decisions/002-semantic-markup-format.md) is PROPOSED, so no note syntax is fixed in code and every class scope stays `undecided`.

## Design constraints retained from the product vision

- Future CSS rules for semantic elements must be scoped and must not alter ordinary Obsidian notes.
- Storage of user data (palettes, etc.) will go through a single adapter, never scattered `loadData`/`saveData` calls.
- The plugin remains mobile-compatible (`isDesktopOnly: false`).
