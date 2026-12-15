# Testing strategy

## Test levels and evidence boundaries

| Level             | What is tested                                                               | Tooling                                   | What a pass proves                                      |
| ----------------- | ---------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| Unit              | Pure domain rules, feature use cases, schemas and serializers                | Vitest                                    | Only the exercised code paths                           |
| Integration       | Sessions, persistence, ZIP import/export, backup/restore and fault recovery  | Vitest with controlled fixtures/fakes     | Integration behavior against synthetic dependencies     |
| DOM/UI contract   | Rendered UI, action wiring, navigation, feedback and accessibility structure | DOM harness and Chromium                  | Browser/DOM behavior, not native Obsidian behavior      |
| Host API contract | Obsidian workspace/plugin API call sequences and failure handling            | Vitest with explicit host doubles         | The tested adapter contract, not the real Obsidian host |
| Host integration  | Plugin lifecycle, workspace, vault, commands, events and native UI           | Disposable Obsidian Desktop profile/vault | Only the exact installed build and recorded host setup  |
| Device smoke      | Android installation, touch, safe areas and lifecycle                        | Disposable vault and physical device      | Only the tested device/app/build combination            |

## Automated suite

Vitest includes `tests/**/*.test.ts` and runs in Node. A zero-test run is a failure; do not enable `passWithNoTests`.

The suite covers semantic catalog and parsing, Palette/Background validation, effect contracts and budgets, Gallery/navigation, action dispatch, persistence, migrations, backup/restore, ZIP import/export, lifecycle wiring and browser E2E support. The exact test-file and test counts belong to the CI run for the commit being reported; they must not be copied forward as timeless facts.

The test `tests/unit/core-import-boundaries.test.ts` statically inspects tracked TypeScript files under `src/core`. It guards the pure-core boundary against external imports, relative imports escaping `src/core`, dynamic imports, `require`, and host/UI/storage/Node globals. It is an architectural regression guard, not a proof of all runtime behavior. Fixture-based negative tests also verify that representative violations are actually rejected.

The lifecycle suite includes `tests/unit/lifecycle/plugin-host-contract.test.ts`, which verifies the workspace-leaf selection sequence, view activation/reveal/focus calls, fallback behavior, activation error reporting and external plugin-data-change handling against explicit test doubles. `tests/unit/lifecycle/esds-main-view-lifecycle.test.ts` separately verifies that the ItemView releases its navigation subscription and root reference on close, including repeated close calls. `tests/unit/platform/package-file-io-lifecycle.test.ts` verifies owner-unload cleanup, browser picker cancellation, missing selection, invalid extension, the 50 MiB limit, successful byte reads and read-failure cleanup. `tests/unit/platform/package-modal-cancellation.test.ts` verifies cancellation settlement for import mode, nested archive review, import report, import selection, export selection and conflict review. These are host API contract tests with test doubles only: they do not instantiate Obsidian, verify native modal/file-picker behavior, or certify Desktop integration.

Coverage reporting is configured, but no coverage threshold is enforced. A passing test count is not evidence of complete requirement coverage.

## Desktop browser UI matrix

The Chromium runner executes the production `MainViewRenderer` after the mobile scenario at 768×1024, 1024×768 and 1440×900. Each viewport records the plugin-root and bottom-navigation widths, five visible navigation controls, minimum control height, horizontal overflow and viewport bounds. It also sends keyboard Tab, Shift+Tab and Enter through the Chrome DevTools input channel, verifies a visible focus indicator, and checks that Enter activates the Backgrounds tab. Screenshots and a JSON evidence record are uploaded by the existing CI browser-E2E artifact step.

This is desktop-sized Chromium UI evidence only. It is not an Obsidian Desktop launch, native modal/file-picker verification, a trusted physical keyboard test, or a substitute for host integration. Those statuses remain separate and must not be promoted by this job.

## Guidelines

- Keep domain rules and pure functions in `src/core`; use feature/application layers and platform adapters for host integration.
- Prefer small, focused tests that document observable behavior.
- Use in-memory or disposable file-system fixtures. Never test against the owner's real vault, notes, settings or plugin data.
- Convert exploratory UI/agent actions into repeatable committed tests.
- A handler-presence test does not prove a complete user journey. Trace visible entry point → capability/input → handler/use case → repository/persistence → authoritative reload → truthful feedback → accessibility.
- Synthetic DOM events are not equivalent to real trusted input or native Obsidian interactions.

## Exact-SHA rule

- Every CI and Package claim must identify the immutable source SHA and the real workflow run.
- For pull requests, CI and Package check out `github.event.pull_request.head.sha`; artifact names use the same source SHA.
- A green run applies only to the commit it actually checked. Any subsequent source or generated-package change requires fresh checks on the final exact HEAD.
- Package PASS proves only the build, inventory, reproducibility, checksums and ZIP structure actually checked by that workflow.

## Required host/device verification

The following remain **NOT VERIFIED** until a dedicated evidence record exists:

1. Install in a disposable Obsidian Desktop profile/vault, enable the plugin, exercise actual UI and inspect console errors.
2. Disable/unload, verify cleanup, then re-enable without duplicate listeners.
3. Verify persistence and reload behavior in the disposable host.
4. Install and smoke-test on a physical Android device, including touch targets and safe-area behavior.
5. Record any claimed real-host performance or rendering measurements.

CI, synthetic adapters, host API contract tests and Chromium browser E2E must never be described as native Obsidian Desktop or physical Android verification.
