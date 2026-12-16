# 2ESDS Render Pipeline Audit — 2026-12-16

## Scope and exact source

- Product repository: [MyFajr/2esds](https://github.com/MyFajr/2esds)
- PR: [#64](https://github.com/MyFajr/2esds/pull/64), OPEN / DRAFT / NOT MERGED.
- Audited branch: `work/gallery-ux-remediation-2026-12-16`.
- Exact source HEAD: `f90c059ccf5057277ce46b5b48178941ac52bcad`.
- Base: `delivery/android-installable` at `12120e727fcab1af2d1f35048552eb8e05a7dab5`; 128 commits ahead, 0 behind.
- Canonical branch and version 0.1.3 remain unchanged.

## Exact-head CI evidence

- CI [49833015794](https://github.com/MyFajr/2esds/actions/runs/49833015794): SUCCESS.
- Package [49833015925](https://github.com/MyFajr/2esds/actions/runs/49833015925): SUCCESS.
- Android Emulator + Appium Preflight [49833015764](https://github.com/MyFajr/2esds/actions/runs/49833015764): SUCCESS.
- Installable ZIP artifact [17016972070](https://github.com/MyFajr/2esds/actions/runs/49833015925/artifacts/17016972070), 474,494 bytes, SHA-256 `96bec1e22fe14a02368f2aca1fbed2783b3eb0b6471bda5d4c5062f996051948`, expires 2026-12-23.
- Android preflight is explicitly not Obsidian E2E: `scripts/android-appium-preflight.sh` creates a UiAutomator2 session against `com.android.settings`, not the Obsidian app or 2ESDS plugin.

## Confirmed source findings

### AUD-01 — Reading View session refresh is incomplete (P0 candidate; source-confirmed)

In `src/app/lifecycle/plugin.ts`, NoteStylingService's `onSessionChanged` callback calls `clearAllEsdsRoots` across discovered documents and then calls only `livePreviewRefresh?.applyActive()`. The Reading View adapter registers a Markdown post-processor that applies styles when Markdown is processed, but the callback does not synchronously re-apply the new session to existing Reading View roots or request a host re-render.

Impact: applying/unapplying a style can clear styles from already-rendered Reading View roots without a guaranteed immediate re-application. Because cleanup iterates all discovered documents, other open ESDS-owned roots can also be cleared while only the active Live Preview surface is refreshed.

Required fix: define one host-surface refresh path that updates every relevant existing Reading View and Live Preview root without cross-note leakage; handle newly active notes and absent roots explicitly. Add regression tests for existing Reading View, multiple open notes/leaves, active-leaf changes, Apply, Unapply, and plugin unload. Verify in real Obsidian host E2E before marking PASS.

### AUD-02 — Main body foreground token is not mapped (contract gap; source-confirmed)

`src/core/palette/engine.ts` emits semantic-role variables and selected typography variables. `buildSemanticClassRules` applies role colours only to elements carrying approved `.st-xx` classes. `src/core/palette/structural.ts` emits a default surface and structural tokens, and its paragraph rule maps body size/line-height/weight but no foreground colour; heading rules map size/weight but no heading foreground.

The current Palette v2 type exposes `semanticRoles`, typography, surfaces, borders, spacing, structural, code, mermaid, callouts, paletteEffects and accessibility, but no explicit global body/text foreground token. The 30 semantic IDs are inline semantic classes, not a general body-text role.

Impact: a palette can contain semantic colours and still leave ordinary note text and headings inheriting the active Obsidian theme. The user's expectation that the palette changes the main text is not currently guaranteed by this contract.

Required fix: make an explicit additive, validated foreground-token decision (schema/type/validator/RenderPlan/CSS engine/preview/tests), or document and enforce a clearly defined existing-token mapping if one is already approved. Do not silently overload an unrelated semantic ID. Add Reading View and Live Preview coverage and verify persistence/reload.

### AUD-03 — Callout pipeline exists; host acceptance is missing (not a confirmed missing implementation)

Source inspection confirms the path: validated Palette callouts are copied into RenderPlan; `buildScopedStylesheet` invokes `buildCalloutStyles`; that parses the Callout contract and delegates CSS rendering, with semantic-role fallback colours. Therefore it is inaccurate to state that Callout support is wholly disconnected from RenderPlan.

Remaining work: inspect the supplied English Galaxy payload against the accepted Callout v1.2 field contract, verify all expected family tokens are actually present after import, then host-test representative callouts/aliases in Reading View and Live Preview on Desktop and Android. A wired code path is not a host PASS.

### AUD-04 — Background generation is present; viewport behavior is not host-verified

The background engine supports solid, linear, radial, conic and repeating gradient layers, opacity, blend modes, ordering, capability filtering, effect budgets and a solid fallback. The generated scope rule paints the adapter's root. Reading View currently chooses the nearest `.markdown-preview-section`; Live Preview chooses the CodeMirror editor root.

Remaining work: host-test the supplied multi-radial Background, including short notes, long notes, scroll, landscape/narrow viewport, split panes, active-leaf changes and reload. Confirm the selected root fills the intended note surface and no clipping/stacking issues occur.

### AUD-05 — PR #64 does not change the RenderPlan/styling implementation

The current PR changes 19 files, chiefly Gallery/navigation, package workflow, Android preflight and tests. It does not modify the RenderPlan builder, Palette engine, Background engine, stylesheet builder, NoteStylingService, or Reading View/Live Preview adapters. Thus the PR's green checks do not validate or repair the newly identified rendering/lifecycle gaps.

## Status

- DONE: exact-head PR metadata, diff inventory, workflow results, ZIP identity and relevant source paths inspected.
- DONE: source-level root causes/contract gaps above recorded with paths and code-level rationale.
- NOT TESTED: actual Obsidian Desktop, actual Obsidian Android, supplied English Galaxy archive import/render, real-note Apply/Unapply.
- NOT CERTIFIED: P0 acceptance, Stage 1–7.
- No product source change, merge, release, tag, force-push or canonical-branch update was made during this audit.

## Next READY block

Block 59: implement AUD-01 lifecycle refresh fix with host-surface regression tests, then define and implement the additive Palette foreground contract for AUD-02. Keep Callout and Background acceptance as separate host-E2E gates. Do not claim Android host PASS from the current Appium preflight.


## Evidence availability correction

The named `2ESDS_English_Galaxy_Palette_and_Background.zip` was not present among the current conversation uploads or accessible personal Library search results, and no matching copy was found in the searched product/task repositories. Therefore its actual JSON payload, token completeness, radial layer values and import behavior have NOT been inspected. This is a material external evidence blocker for AUD-03/AUD-04; do not infer payload defects or acceptance from the filename or earlier description. Re-run the payload audit when the archive is attached or its exact repository path is supplied.
