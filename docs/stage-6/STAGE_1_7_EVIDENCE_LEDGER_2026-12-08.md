# Stage 1–7 Evidence Ledger (HEAD-bound)

**Branch:** `feature/android-gallery-ux`
**Code SHA (package-verified):** `676bf23d0178e618a48af8f77873bcc3bcb43411`
**Ledger updated:** in the docs-only commit that immediately follows `676bf23`; its exact SHA is recorded in TZ cycle report 03. All figures below are pinned to `676bf23`, not carried forward.
**Purpose:** Traceability after post-0.1.3 gap closure. Android/Desktop host runtime remains NOT VERIFIED — OWNER WAIVED / NON-BLOCKING.

## Quality gate

| Check            | Result                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| package version  | **0.1.3** (package.json, manifest.json, versions.json in sync)                                                                          |
| tests            | **807 PASS / 89 test files** (raw CI Vitest log, job 147507606956 at `676bf23`)                                                         |
| Quality gate     | SUCCESS — run 48075023788 on `676bf23`                                                                                                  |
| Package workflow | SUCCESS — run 48075037755 on `676bf23`; reproducible build, dist inventory, SHA-256 and ZIP entry integrity all completed (not skipped) |
| Draft PR         | https://github.com/MyFajr/2esds/pull/28 (OPEN / DRAFT / NOT MERGED)                                                                     |

Superseded historical counts (retained, no longer current): 591 tests at the pre-audit snapshot; 594 tests / 77 files at `ea4f24f`. Do not reuse these numbers for newer SHAs.

## P0/P1 unit disposition (post-0.1.3 execution)

| Unit | Scope                                               | ADR          | Status |
| ---- | --------------------------------------------------- | ------------ | ------ |
| P0-A | Full typed Callout v1.2 contract                    | ADR-013      | DONE   |
| P0-B | Version-adaptive `--callout-color` serialization    | ADR-012      | DONE   |
| P0-C | Strict Palette schema + token resolver              | ADR-014      | DONE   |
| P0-D | Safe typed CSS emitter + security matrix            | ADR-015      | DONE   |
| P0-E | Real WCAG contrast pipeline                         | ADR-016      | DONE   |
| P1-A | 30-ID visual contract (Reading View + Live Preview) | ADR-019      | DONE   |
| P1-B | Palette traceability matrix + orphaned tokens       | ADR-020      | DONE   |
| P1-C | Gallery G01–G23 re-audit; G20/G21 persistence fix   | ADR-018      | DONE   |
| P1-D | Design-system preview via production pipeline       | ADR-021      | DONE   |
| P1-E | Effect budget measurable units + device budgets     | ADR-017      | DONE   |
| P1-F | ZIP interop/fuzz fixture matrix                     | (tests only) | DONE   |
| P1-G | ESLint failure propagation; docs/ledger rebind      | (CI/docs)    | DONE   |
| P1-H | Owned-variable cleanup leak closure                 | (fix)        | DONE   |

Gallery findings G01–G23 final dispositions: see `docs/architecture/decisions/018-gallery-findings-reconciliation.md`.

## Explicitly not claimed

- Android physical device acceptance: PHYSICAL HOST RUNTIME NOT VERIFIED — OWNER WAIVED / NON-BLOCKING
- Manual Desktop host QA: not requested, not a stop condition
- Full Callout v1.2 geometry/icon matrix beyond color/structure: deferred (ADR-011 scope)
- Token-level syntax highlighter theme: deferred (ADR-011)

## Artifacts

- ZIP: `dist/2ESDS-Android-install-0.1.3.zip` + `dist/SHA256SUMS` (verified inside the Package runner at `676bf23`; not published as a downloadable Actions artifact)
- Compare/PR: https://github.com/MyFajr/2esds/pull/28
