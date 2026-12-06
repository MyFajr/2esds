# Testing strategy

## Levels

| Level       | What is tested                                  | Tooling        | When     |
| ----------- | ----------------------------------------------- | -------------- | -------- |
| Unit        | Pure logic in `core` and feature use-cases      | Vitest         | Stage 2+ |
| Integration | Adapters + controlled fixtures                  | Vitest + fakes | Later    |
| Manual      | Plugin load/unload, UI, real Obsidian behaviour | Test vault     | Always   |

## Current state (Stage 2)

- Vitest runs the semantic domain unit tests in a plain Node environment, without Obsidian or a browser:
    - `tests/unit/semantic-classes/catalog.test.ts` — the golden contract: exactly 30 IDs, five groups 6/8/4/5/7, no forbidden IDs, required fields, no visual data, undecided scopes.
    - `tests/unit/semantic-classes/api.test.ts` — public API behaviour: immutable data, safe lookups, stable order, symmetric combination lookups.
    - `tests/unit/semantic-classes/validation.test.ts` — validator behaviour: unknown and duplicate IDs, undecided pairs, determinism, no input mutation, registry self-check.
- The Phase 1 plugin class is still verified by CI (typecheck, lint, production build).
- Markup format fixtures do not exist yet: ADR-002 is PROPOSED, and fake parser tests are not allowed until the syntax contract is accepted.

## Guidelines

- Keep domain rules and pure functions in `core` (or feature application layers) so they can be tested without Obsidian.
- Prefer small, focused tests that document behaviour.
- Integration tests will use in-memory or file-system fixtures; never the user's real vault.
- Manual checklist for every release candidate:
    1.  Production build succeeds.
    2.  Plugin installs in a clean test vault.
    3.  Enable → no console errors.
    4.  Disable → no leftover handlers or resources.
    5.  Re-enable → no duplicate registrations.
    6.  (When applicable) basic smoke on Android.

## Pending manual verification (Phase 1 + Stage 2)

- Install the production build in a dedicated test vault and run manual checklist items 2–5 above (Desktop). Status: **NOT VERIFIED**.
- Repeat the basic smoke check on an Android device. Status: **NOT VERIFIED**.
- Obsidian verification of the markup format candidates (ADR-002, Reading View, Live Preview, Desktop, Android). Status: **NOT VERIFIED**.
- These checks have not been performed and must not be described as done until recorded.
