# Testing strategy

## Levels

| Level       | What is tested                                  | Tooling        | When   |
| ----------- | ----------------------------------------------- | -------------- | ------ |
| Unit        | Pure logic in `core` and feature use-cases      | Vitest         | TBD    |
| Integration | Adapters + controlled fixtures                  | Vitest + fakes | Later  |
| Manual      | Plugin load/unload, UI, real Obsidian behaviour | Test vault     | Always |

## Current state (Phase 1)

- Vitest is configured and runs with `passWithNoTests` because Phase 1 contains no standalone domain logic to unit-test.
- The Phase 1 plugin class is verified by CI (typecheck, lint, production build), not by unit tests.
- No tests that only assert `true === true`.
- No attempt to drive the real Obsidian UI from unit tests.

## Guidelines

- Keep domain rules and pure functions in `core` (or feature application layers) so they can be tested without Obsidian.
- Prefer small, focused tests that document behaviour.
- Integration tests will use in-memory or file-system fixtures; never the user’s real vault.
- Manual checklist for every release candidate:
    1. Production build succeeds.
    2. Plugin installs in a clean test vault.
    3. Enable → no console errors.
    4. Disable → no leftover handlers or resources.
    5. Re-enable → no duplicate registrations.
    6. (When applicable) basic smoke on Android.

## Pending manual verification (Phase 1)

- Install the production build in a dedicated test vault and run manual checklist items 2–5 above (Desktop). Status: **NOT VERIFIED**.
- Repeat the basic smoke check on an Android device. Status: **NOT VERIFIED**.
- These checks have not been performed and must not be described as done until recorded.
