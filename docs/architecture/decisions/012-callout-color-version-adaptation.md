# ADR-012: Version-adaptive `--callout-color` serialization (host apiVersion)

**Status:** Accepted (supersedes ADR-010 decision 1 in part)
**Date:** 2026-12-08

## Context

ADR-010 fixed the emission of `--callout-color` as a legacy RGB triplet. The Obsidian
1.13.0 release (desktop changelog, 2026-05-28) changed the host contract for
`--callout-color` from a comma-separated RGB triplet consumed as
`rgb(var(--callout-color))` to a **full CSS color value**. The plugin's
`minAppVersion` remains 1.5.0, so both host generations are in support range and
the emitted format must be selected per runtime host.

The only sanctioned source for the runtime version is the official public
`apiVersion` export from `obsidian.d.ts` (`export let apiVersion: string`).
Undocumented internals (manifest guessing, `process.versions`, CSS feature
sniffing) are not used.

## Conflict note (missing owner spec file)

The task references the owner's Callout v1.2 specification
`2ESDSCallout_спец_согласов_v1.2(1).md` (SHA-256 `1857936...`) as normative for
the callout contract. That file was **not found** in the `MyFajr/TZ` repository
(main or any branch) at the time of this work. The P0-A/P0-B normative list in
the governing task (`POST_0_1_3_GAP_CLOSURE_AFTER_EA4F24_AUTONOMOUS_TASK_2026-12-08.md`
§4) is therefore used as the source of truth. Per the task's conflict rule, this
discrepancy is recorded here instead of being silently resolved. If the owner's
spec later reappears and contradicts this ADR, this ADR must be amended before
any behavioral change.

## Decision

1. Parse the host `apiVersion` with a **strict numeric semver** grammar
   (`major.minor.patch`, digits only). Prerelease/build metadata, partial
   versions, empty and non-numeric values are all "unknown".
2. For `apiVersion >= 1.13.0` (constant
   `CALLOUT_COLOR_CSS_MIN_HOST_VERSION = "1.13.0"`): serialize the family base
   color as a **full CSS color** — `rgb(r, g, b)` when opaque,
   `rgba(r, g, b, a)` otherwise. Alpha from `#RRGGBBAA`/`rgba()` tokens is
   preserved.
3. For `1.5.0 <= apiVersion < 1.13.0`: serialize the **legacy RGB triplet**
   `R, G, B` (alpha cannot be represented in this host contract and is never
   folded into the triplet; alpha-bearing surface tokens remain separately
   validated).
4. For **unknown** (missing, empty, unparseable, prerelease) versions: emit the
   legacy triplet as the least-bad default **plus** the explicit accent
   properties (border/background/title color from the same RGB channels), and
   record a `HOST_API_VERSION_UNKNOWN` warning diagnostic. This state is
   explicitly **unproven**: it never counts as a PASS for host-contract claims,
   and physical-host verification stays with the owner (owner-waived for
   Android/Desktop per the task).
5. The decision is computed once per style session from the plan's
   `hostApiVersion` field (public `apiVersion` wired in `plugin.ts`), flows
   through `RenderPlanInput` → `RenderPlan` → `buildScopedStylesheet` →
   `buildCalloutStyles`, and never reads host internals.
6. Explicit accent properties are always emitted from deconstructed RGBA
   channels (`rgba(r, g, b, 0.45)` border, `rgba(r, g, b, 0.08)` background,
   `rgb(r, g, b)` title/icon) so hosts that ignore `--callout-color` entirely
   still render family accents.

## Consequences

- ADR-010 decision 1 (unconditional triplet) is superseded; decisions 2–3
  (explicit accents, minAppVersion unchanged) remain in force.
- Tests must cover the version matrix: `1.5.0` → triplet, `1.12.9` → triplet,
  `1.13.0` → CSS color, current API → CSS color, unknown/invalid → triplet +
  diagnostic, unproven.
- Old hosts ignore an emitted full CSS color without crashing (the variable is
  consumed inside `rgb()` by the host; a CSS color value there is invalid on
  old hosts and falls back to the host default), which is why format selection
  — not dual emission — is the chosen mechanism.
- Unknown-version sessions are safe but their callout host contract is reported
  as unproven in evidence ledgers and reports.
