# ADR 001: Modular monolith and toolchain

**Status:** Accepted  
**Date:** 2026-12-01  
**Context:** Phase 1 foundation of the 2ESDS Obsidian plugin.

## Decision

1. **Architecture** — Feature-oriented modular monolith.  
   Single package, single build, clear layer boundaries (`core` pure, `app` composition, future `features` vertical).  
   Rejected: micro-services, monorepo with multiple packages, heavy DI container, internal plugin system.

2. **Language & type system** — TypeScript with `strict: true` and additional strict flags (`noImplicitOverride`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, etc.).  
   Rationale: catch defects early; keep the pure domain testable without Obsidian.

3. **Bundler** — esbuild (same approach as the official Obsidian sample plugin).  
   Fast, simple, produces a single `main.js` that Obsidian loads. Externalises the Obsidian API and Node builtins.

4. **Package manager** — npm with committed `package-lock.json`.  
   Reproducible installs for local development and CI (`npm ci`).

5. **Lint & format** — ESLint flat config + typescript-eslint + eslint-plugin-obsidianmd; Prettier for formatting.  
   Type-aware linting is enabled through `recommendedTypeChecked`; it stays fast at the current codebase size and will be revisited if that changes.

6. **Tests** — Vitest for pure logic and unit tests that do not need the Obsidian UI.  
   No fictitious tests. Vitest runs with `passWithNoTests` until the first real unit tests exist; coverage reporting is prepared but not enforced until real logic exists.

7. **Node version** — Node.js 24 LTS, pinned to an exact version in `.nvmrc` (currently `24.23.0`); `engines.node` keeps the minimum at Node 22.  
   Compatible with the chosen toolchain; long support window.

## Consequences

- New features are added as directories under `src/features/` with internal layers only when needed.
- `core` stays free of Obsidian so unit tests remain simple and fast.
- CI and local `npm run check` enforce the same quality gate.
- Future UI library choice is deferred until a real interface appears and mobile compatibility is verified.
