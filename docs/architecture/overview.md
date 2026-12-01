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

## Current structure (Phase 1)

```
src/
  main.ts                     # re-exports plugin class
  app/
    lifecycle/
      plugin.ts               # ESDSPlugin extends Plugin
  core/
    types/
      version.ts              # pure helper (example of testable core)
```

Feature folders (`semantic-classes`, `palettes`, `appearance`, `settings`) and the rest of the platform/infrastructure layers will appear when the corresponding functionality is implemented.

## Design constraints retained from the product vision

- Future CSS rules for semantic elements must be scoped and must not alter ordinary Obsidian notes.
- Storage of user data (palettes, etc.) will go through a single adapter, never scattered `loadData`/`saveData` calls.
- The plugin remains mobile-compatible (`isDesktopOnly: false`).
