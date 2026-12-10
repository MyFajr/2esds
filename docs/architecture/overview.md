# Architecture overview

## Chosen architecture

**Feature-oriented modular monolith.** 2ESDS is one Obsidian plugin, one TypeScript codebase, one production bundle and one installable package. Its modules are organised around user-facing capabilities, with explicit boundaries and inward-facing dependencies.

The accepted baseline is [ADR 001: Modular monolith and toolchain](decisions/001-modular-monolith-and-toolchain.md). This document describes the current implementation layout and the rules for extending it; it does not authorize a broad rewrite.

## Current source layout

```text
src/
  main.ts                         # thin Obsidian entry point
  app/
    lifecycle/
      plugin.ts                   # plugin lifecycle and composition root
  core/
    background/                   # pure background model and validation
    effects/                      # effect registry and bounded runtime
    palette/                      # palette grammar, colors, validation and contrast
    semantic-classes/             # canonical semantic IDs, groups and rules
    semantic-markup/              # accepted markup parser and contracts
    visualization/                # render plans, Callout contract, safe CSS output
  features/
    actions/                      # canonical action contracts, policy and dispatcher
    catalogs/                     # catalog models and repository bridges
    editors/                      # editor sessions
    navigation/                   # Gallery/navigation UI and action entry points
    persistence/                  # library repositories, import/export and recovery
    selection/                    # selection state and bulk-selection model
    shared-ui/                    # reusable UI contracts, components and feedback
    styling/                      # note-assignment and styling workflows
  platform/
    obsidian/                     # Obsidian API adapters
      live-preview/
      persistence/
      reading-view/
      styles/
      view/
```

The layout is capability-oriented, not a requirement to create a separate package for every folder. Keep cohesive behavior together and extract a module only when it creates a real boundary or allows independent change/testing.

## Dependency direction and boundaries

- `main.ts` delegates to the plugin in `app/lifecycle`; it should remain a thin host entry point.
- `app/lifecycle` is the composition root. It creates services, supplies explicit dependencies and registers/unregisters plugin-owned resources.
- `features` implement user workflows and may depend on stable contracts from `core`; cross-feature interaction must use explicit typed interfaces rather than hidden global state.
- `core` contains deterministic domain rules, types, parsers and render planning. It must not import Obsidian, DOM, Electron, Node.js or storage APIs.
- `platform/obsidian` adapts host APIs to feature/core contracts. Host-specific behavior must not leak into pure domain code.
- Persistence must go through the established repository/adapter boundary. Do not scatter direct `Plugin.loadData`/`Plugin.saveData` calls through UI or domain modules.

Avoid circular imports, global service locators, implicit mutable singletons, speculative abstractions, unnecessary event buses, microservices, multiple independently versioned packages or a heavyweight dependency-injection container. Use constructor/function injection at composition boundaries and small explicit contracts.

## Lifecycle ownership

Every event listener, DOM handler, interval, observer or child component must have an explicit owner and cleanup path. Prefer Obsidian's `Component` lifecycle helpers such as `registerEvent`, `registerDomEvent` and `registerInterval`, or a child `Component` whose lifetime is attached to the owning component. Do not leave callbacks attached after a view or plugin unloads.

See the [official Obsidian lifecycle-management guide](https://docs.obsidian.md/plugins/guides/lifecycle-management).

## UI, accessibility and platform compatibility

- Prefer native Obsidian controls and semantics where they fit; do not introduce a UI framework without a demonstrated need and a verified mobile-compatible build.
- Interactive controls need meaningful accessible names, correct roles/states, visible focus, predictable keyboard behavior and focus restoration when dialogs/overlays close or content is removed.
- Distinguish keyboard focus from selection. For composite widgets, follow the applicable WAI-ARIA Authoring Practices pattern rather than inventing key behavior.
- Keep Android support: `manifest.json` must retain `isDesktopOnly: false`; never import Node.js, Electron or `fs` into Android runtime paths.
- Do not claim real Android/Desktop host verification from DOM/unit tests. Record physical host checks separately.

Reference: [W3C WAI-ARIA Authoring Practices — keyboard interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/).

## Change and verification strategy

1. Make the smallest cohesive change within the owning feature or adapter.
2. Keep public contracts typed and backward-compatible where practical; add an explicit migration when persisted data contracts must change.
3. Add unit tests for pure rules, integration tests for adapter/persistence contracts and DOM/UI tests for user-visible interaction.
4. Exercise failure, cancellation, retry, cleanup and reload paths for stateful workflows.
5. Run `npm run check:full` and the package workflow on the exact commit intended for integration.
6. Verify that generated build outputs, manifest/version metadata, checksums and the installable ZIP all correspond to that same source commit.

Build/test evidence is commit-specific. A green check on a prior SHA does not validate later source changes.


## Stage 7 Trash workflow

The Trash screen is a first-class navigation destination rather than a status message from the dispatcher. It reads `TrashRecord` values from the persistence repository and renders a view through the shared UI primitives.

All changes remain action-dispatched:
- restore selects the precise category or object and invokes the canonical restore action;
- permanent deletion requires an explicit, per-record confirmation;
- emptying the Trash requires a separate collection-wide confirmation;
- cancel never dispatches a mutation.

The renderer owns only transient confirmation/focus state. It does not write repositories directly. Confirmation panels have accessible group names, and focus moves to the confirmation action when a panel opens, returns to the initiating control on cancel, and returns to the Trash heading after a completed operation. UI-harness tests cover open/list/restore, permanent-delete confirmation/cancel and empty-Trash confirmation/cancel, including focus restoration.

Physical Obsidian Android/Desktop host behavior remains a separate owner-side verification step; automated UI tests do not claim device acceptance.
