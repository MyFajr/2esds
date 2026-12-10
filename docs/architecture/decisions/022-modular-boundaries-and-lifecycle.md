# ADR 022: Modular boundaries, lifecycle ownership and accessible interaction

**Status:** Accepted  
**Date:** 2026-12-10  
**Decision authority:** Delegated technical authority for the 2ESDS Stage 1–7 continuation  
**Related decision:** [ADR 001 — Modular monolith and toolchain](001-modular-monolith-and-toolchain.md)

## Context

2ESDS now contains several cohesive capabilities in one Obsidian plugin: semantic styling, palette/background processing, Gallery/navigation, action dispatch, selection, editing, persistence and host adapters. The architecture must remain easy to extend without creating needless package boundaries or weakening the Obsidian host lifecycle.

## Decision

1. Keep a **feature-oriented modular monolith**: one plugin, one repository, one production bundle and one installable package. Organize code around cohesive user capabilities. Do not split into microservices, multiple packages or an internal plugin framework without concrete evidence.
2. Preserve inward dependency direction. Keep deterministic domain rules and contracts in pure TypeScript under `core`; keep Obsidian APIs in `platform/obsidian`; wire dependencies in the single application composition root. Features communicate through small, explicit, typed contracts. Do not introduce global service locators, implicit mutable singletons or a heavyweight DI container.
3. Make lifecycle ownership explicit. Every listener, timer, observer, DOM handler, child component and view-owned resource must be cleaned up when its owner unloads. Prefer Obsidian `Component` helpers (`registerEvent`, `registerDomEvent`, `registerInterval`) and child-component ownership.
4. Keep persistence behind the established repository/adapter boundary. UI and domain modules must not write plugin data directly. Persisted contract changes require an explicit migration and regression tests.
5. Use established accessibility patterns. Interactive controls need meaningful accessible names and states, visible and predictable focus, and keyboard behavior based on the relevant WAI-ARIA Authoring Practices pattern. Distinguish focus from selection and restore focus appropriately after overlays, dialogs or destructive updates.
6. Preserve Android/Desktop compatibility: `isDesktopOnly: false`; no Node.js, Electron or filesystem imports in Android runtime paths. Verify host-dependent behavior separately from automated DOM tests.
7. Associate typecheck, lint, formatting, unit/integration/UI tests, production build and package validation with the exact source SHA proposed for integration. The installable ZIP, manifest, generated bundle and checksums must correspond to that SHA.

## Rationale

The modular monolith keeps deployment and installation simple while allowing internal feature ownership and testable domain modules. Ports/adapters and a single composition root isolate host and storage details without the cost of multiple packages or an elaborate DI framework. Explicit resource ownership follows Obsidian's lifecycle model. Pattern-based keyboard behavior is more predictable and accessible. Exact-SHA gates and reproducible packages improve traceability and rollback.

This deliberately favors cohesive modules and stable contracts over premature abstraction. Refactor only when a real cohesion, testing, dependency or performance problem is demonstrated. Existing accepted ADRs, product specifications and scope constraints remain binding.

## Consequences

- Add capabilities to the feature module that owns the user workflow.
- Keep host-specific behavior in Obsidian adapters and pure domain logic independently testable.
- Extract shared UI only when multiple features genuinely reuse it.
- Treat lifecycle cleanup, focus and keyboard behavior as acceptance criteria for user-facing work.
- Run a fresh exact-SHA package gate after source/package changes.

## References

- Obsidian Developer Documentation — [Manage plugin lifecycle](https://docs.obsidian.md/plugins/guides/lifecycle-management).
- W3C WAI — [ARIA Authoring Practices Guide: Developing a Keyboard Interface](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/).
- GitHub Docs — [About protected branches and required status checks](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).
