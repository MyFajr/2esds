# AGENTS.md — rules for humans and AI working on 2ESDS

## Purpose

2ESDS is an Obsidian plugin for professional semantic styling of educational notes.  
This repository is a **modular monolith**. Keep boundaries clear.

## Architecture boundaries

- `src/main.ts` — thin entry point only.
- `src/app` — lifecycle and composition root.
- `src/core` — pure types, rules, contracts. **No** Obsidian, DOM, UI or storage imports.
- `src/features` — vertical feature modules (added when a feature is implemented).
- `src/platform/obsidian` — Obsidian API adapters.
- `src/infrastructure` — external implementations (storage, etc.).
- `src/ui` — shared UI only when reused by multiple features.
- `src/styles` — plugin-scoped styles.

Dependency direction: `main → app → features → core`.  
Platform/infrastructure implementations are wired in `app`.

## Hard rules

1. **Do not** implement the 32 decorative user Callouts. They are permanently out of scope.
2. **Do not** use `any`, `@ts-ignore`, `@ts-expect-error` or disable strict TypeScript/ESLint rules without a documented, localised reason.
3. **Do not** import Node.js, Electron or `fs` APIs into code that must run on Android. Keep `isDesktopOnly: false`.
4. **Do not** call `Plugin.loadData` / `Plugin.saveData` from many places — use a single storage adapter when storage appears.
5. **Do not** change files unrelated to the current task.
6. **Do not** push directly to `main`. Work on feature branches.
7. **Do not** claim that a command, test or build passed unless it was actually run.
8. Register events and DOM handlers only through Obsidian lifecycle helpers (`registerEvent`, `registerDomEvent`, `registerInterval`, …).

## Stage 2 pointers

- Stage 2 docs live in `docs/phase-2/` (`WORKLOG.md` is the resumable state; the owner adds the full Stage 2 specification document there).
- The semantic catalog's single executable source of truth is `src/core/semantic-classes/`; `docs/phase-2/semantic-catalog.md` documents it and the tests pin it.
- The note markup format is decided: `docs/architecture/decisions/002-semantic-markup-format.md` (ACCEPTED, Task 32 addendum) and `docs/architecture/decisions/004-semantic-inline-scope.md` (ACCEPTED) fix the inline bracketed span syntax. Extending the grammar beyond ADR-004 requires a new ADR.
- Combination statuses live in the accepted matrix (`docs/phase-2/combination-matrix.md`); 352 pairs remain `UNDECIDED` — never treat `UNDECIDED`, `CONTEXTUAL` or `DISALLOWED` pairs as allowed.

## Acceptance vs host QA (2026-12-08)

- Green CI / package workflows prove the automated matrix only.
- **Android phone / Desktop Obsidian interactive QA is owner-gated** and is not required for a green merge of code-only residual fixes.
- Never claim host acceptance from unit tests alone.
