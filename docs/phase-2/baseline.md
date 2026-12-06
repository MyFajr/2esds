# Phase 2 baseline (subphase 2.0)

Date: 1 December 2026.
Specification: Stage 2 ТЗ ("Система 30 семантических классов").

## Git state

| Item                       | Value                                                                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default / Phase 1 branch   | foundation/phase-1-project-foundation                                                                                                              |
| Base commit                | cede595549bf617fd1ea77ed744bc0f9dcbffa33 ("chore: close Phase 1 audit findings")                                                                   |
| Working branch for Phase 2 | feature/phase-2-semantic-classes (created from the base commit)                                                                                    |
| Merged Phase 1 work        | PR #3 (audit remediation), merged 2026-12-01                                                                                                       |
| Closed without merge       | PR #4 (foundation cleanup: unused devDependencies, .editorconfig) — owner decision still pending; its changes are NOT part of the Phase 2 baseline |
| Open Dependabot PRs        | #1, #2, #5, #6, #7, #8, #9 (dependency bumps; out of Stage 2 scope)                                                                                |

## Baseline quality gate

The local agent environment has no Node.js runtime, so the existing
project checks were not executed locally. Evidence is the actual CI run
on the untouched base commit:

| Check                      | Evidence                                 |
| -------------------------- | ---------------------------------------- |
| CI quality gate on cede595 | CI run #35, completed successfully (28s) |

| Script               | Command                           | Baseline result                       |
| -------------------- | --------------------------------- | ------------------------------------- |
| npm run typecheck    | tsc --noEmit                      | PASS via CI run #35 (not run locally) |
| npm run lint         | eslint .                          | PASS via CI run #35 (not run locally) |
| npm run format:check | prettier --check .                | PASS via CI run #35 (not run locally) |
| npm run test         | vitest run                        | PASS via CI run #35 (passWithNoTests) |
| npm run build        | esbuild production build          | PASS via CI run #35 (not run locally) |
| npm run check        | aggregate gate (all of the above) | PASS via CI run #35 (not run locally) |

`npm ci` was not run by the agent; the CI run installs from the lockfile.

## Phase 1 architecture (actual state)

```
src/
  main.ts                     # thin entry point (re-exports the plugin class)
  app/
    lifecycle/
      plugin.ts               # ESDSPlugin extends Plugin (minimal lifecycle)
```

- Layering contract: main → app → features → core; platform/infrastructure
  adapters are wired in app (see docs/architecture/overview.md and
  docs/architecture/decisions/001-modular-monolith-and-toolchain.md).
- `core/`, `features/`, `platform/`, `infrastructure/` do not exist yet;
  they appear together with the first real code of their stage.
- AGENTS.md hard rules that bind Stage 2: no `any`/`@ts-ignore`, no direct
  pushes to main, no decorative Callouts, `npm run check` must pass, no
  placeholder/stub code.
- Toolchain: TypeScript 5.8 (strict + exactOptionalPropertyTypes),
  ESLint 9 (eslint-plugin-obsidianmd recommended, type-aware), Prettier
  (tabs, width 100), Vitest 3 (node environment, `passWithNoTests: true`),
  esbuild build, Node 24 pinned in .nvmrc.

## Existing semantic-class traces

Repository code search for `semantic` and `st-` returns no source hits:
Phase 1 contains no semantic-class implementation, documentation or
leftovers that would conflict with the Stage 2 specification. The
semantic feature module will be created from scratch inside the existing
architecture (no rollback or rewrite of Phase 1 decisions is needed).

## Constraints recorded for later subphases

- The agent cannot execute Obsidian (Desktop/Android) in this environment;
  any manual vault verification stays NOT VERIFIED until the owner performs it.
- CI runs only on the default branch and on pull requests targeting it,
  so intermediate pushes to the feature branch are not gated; the final
  Phase 2 PR is the quality-gate checkpoint.

## Stage 2 specification placement

The Stage 2 specification document is to be committed as
docs/phase-2/spec/ТЗ-Этап-2.md in the next subphase so that AGENTS.md
and later prompts can reference a stable in-repo path (AGENTS.md already
points readers at the repository instructions and the phase docs).
