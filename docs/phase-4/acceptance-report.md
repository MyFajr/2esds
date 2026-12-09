# Stage 4 Acceptance Report (current evidence)

**Branch:** `feature/phase-4-rendering-engine`  
**Current HEAD:** `a279c641ad41103ac36ae388f06d90f87683bcd0` (documentation-only after the tested code commit)  
**Code commit with green CI:** `e872c10d37c9047cec5411b31cc86fdce9bf21cb`  
**CI:** [Run #95 — Quality gate](https://github.com/MyFajr/2esds/actions/runs/46940451631) — PASS (typecheck, lint, format check, tests, build).

## Sub-stages

| Sub-stage                 | Status  | Notes                                                                                                                                                                                              |
| ------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4.0 Baseline              | PASS    | Source branches/contracts traced; Stage 2 PR #10 remains open.                                                                                                                                     |
| 4.1 Validators            | PASS*   | Palette/background validators and registry tests pass. TZ Stage 3 palette fixture and visual mapping now use the plugin's exact 30 IDs.                                                            |
| 4.2 Render Plan Builder   | PASS    | Deterministic pure plan; UNDECIDED combinations are not auto-styled.                                                                                                                               |
| 4.3 Palette Engine        | PARTIAL | 30 semantic roles and structural CSS are implemented. Per-type palette Callout tokens remain undefined in the published schema; native Obsidian Callouts are preserved without a blanket override. |
| 4.4 Background Engine     | PASS*   | Solid, linear, radial, conic and repeating gradients; per-layer opacity applied to color stops. Obsidian runtime rendering remains NOT VERIFIED.                                                   |
| 4.5 Effect Runtime        | PASS*   | Registry and deterministic budget logic covered by tests; real device performance thresholds not measured.                                                                                         |
| 4.6 Reading View Adapter  | PARTIAL | Post-processor applies scoped styling to existing class-bearing elements. No production parser while inline ADR-002 remains PROPOSED.                                                              |
| 4.7 Live Preview Adapter  | PARTIAL | Root/session scaffold only; no CM6 semantic decorations until inline ADR-002 is ACCEPTED.                                                                                                          |
| 4.8 Lifecycle / isolation | PASS*   | Lifecycle and cleanup paths have automated coverage; real Vault reload remains NOT VERIFIED.                                                                                                       |
| 4.9 Automated QA          | PASS*   | CI #95 passes all automated gates. Desktop/Android and visual runtime checks remain deferred until full assembly.                                                                                  |
| 4.10 Documentation        | PASS    | Worklog, adapter contract, owner decisions and acceptance report updated.                                                                                                                          |

## Owner constraints now recorded

- Exactly the current 30 Stage-2 IDs; old IDs removed from Stage 3 mapping and valid fixture.
- `:::` is flashcard markup, not ESDS syntax.
- Block structures use native Obsidian Callouts; no custom block delimiter or 32 decorative Callouts.
- Table cells/rows/columns receive no background fills.
- ADR-002 remains PROPOSED for inline semantic markup only.

## Remaining blockers / deferred work

1. Inline semantic markup prototype and ADR-002 acceptance require the eventual assembled plugin and real Obsidian checks.
2. Live Preview CM6 semantic decorations depend on ADR-002 acceptance.
3. Stage 3 does not define the exact per-type Callout JSON token shape. No schema fields are invented; native Callout styling is preserved.
4. Desktop/Android runtime QA and actual performance measurements are deferred until full plugin assembly, per owner instruction.
5. Merge is not performed; Stage 4 PR #14 remains draft.

**Overall Stage 4 status: PARTIAL — core automated implementation is green; parser/CM6 and runtime acceptance are intentionally gated.**


## Cycle 04 source reconciliation — 2026-12-09

This dated addendum supersedes earlier statements that the owner markup decision
or Callout v1.2 source is unavailable. ADR-002 is ACCEPTED; ADR-004 fixes inline
scope for all 30 IDs. The owner Callout v1.2 source SHA-256 is
`185793623615c3b009f6ac0bc31b1eda830515ff8fd7fecfb3c05239654ca8fc`.

Palette v2, Background v1 and Callout v1.2 JSON Schema documents now exist.
Their structural tests are being added, but Draft 2020-12 meta-schema validation
and a shared schema/runtime valid-invalid corpus have not yet passed. Schema
conformance therefore remains PARTIAL.

Callout contrast code now evaluates translucent solid surfaces against both
page bounds, works without an accent when explicit role colors/surfaces exist,
checks independent border sides, and reports UNKNOWN when an explicit color
cannot be evaluated. Gradient contrast still samples stop/intermediate points;
it is not a mathematical continuous-minimum proof and remains PARTIAL.

Host Obsidian Desktop/Android runtime is NOT VERIFIED and was owner-waived for
this cycle. This report does not convert automated CI into host evidence.


## Cycle 04 F02 supersession — 2026-12-09

The earlier statement that gradient contrast still relied on discrete stop and
intermediate samples is superseded. The current implementation computes a
conservative lower bound over every gradient stop segment using bounded
sub-intervals. It includes the fallback surface and alpha compositing. This is
not an exact closed-form minimum, but it is a guaranteed lower bound under the
declared sRGB interpolation model and cannot create a false PASS.

The render plan supplies only known page surfaces. Palette solid surfaces and
layer-free Background base/fallback colors are usable; layered or unresolved
backgrounds remain UNKNOWN. No arbitrary white/black assumption is used.
Title, body, links, icons, separators, per-side borders and focus-visible
indicators are checked with their respective text/UI thresholds. Automated
CI for the exact Cycle 04 head remains the verification gate; host runtime is
still NOT VERIFIED and owner-waived.
