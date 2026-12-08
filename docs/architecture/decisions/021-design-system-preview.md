# ADR-021: Compact design-system preview through the production pipeline

- **Status:** Accepted
- **Date:** 2026-12-08
- **Scope:** `src/features/navigation/main-view-renderer.ts`, `src/features/persistence/library-repository.ts`, `src/features/shared-ui/i18n-ru.ts`, `tests/unit/gallery/design-system-preview.test.ts`
- **Task:** POST_0_1_3 gap closure, unit P1-D (meaningful visual previews and deterministic covers)

## Context

The Details large preview for palettes showed only a role-color swatch grid
(30 colored labels) regardless of whether the record carried a full validated
payload. P1-D requires a compact but representative design-system preview —
base surface, body typography, selected semantic roles, headings, inline and
block code, a table sample without cell fills, and a standard Callout sample —
while background previews already use the production render plan with honest
legacy degradation, covers are deterministically resolved (type / category /
membership / trashed validation with fallback), and pagination stays bounded
(pageSize 50 + keyset continuation, ADR-018).

## Decision

### 1. Palette design-system preview via validate → RenderPlan → scoped stylesheet

When a palette record carries a `payload` (Palette Schema v2), the Details
preview now runs it through the production pipeline
(`createStyleSession` → `validatePaletteV2` → `buildRenderPlan` →
`buildScopedStylesheet`) with a dedicated preview scope
`.esds-design-preview`, and injects the emitted scoped stylesheet into a
bounded sample containing exactly:

- base surface (`surfaces.default` via `--esds-surface-default`);
- three heading levels H1–H3;
- a body paragraph with `st-de` / `st-im` / `st-wa` inline semantic roles;
- an inline-code run and a fenced-style `pre > code` block;
- a 2×2 table sample (header distinction only; the emitter guarantees no
  cell background fills);
- one standard Callout sample (`div.callout[data-callout="note"]` with
  `callout-title` / `callout-content`, colored by palette tokens/roles);
- a bounded strip of six representative semantic roles
  (`st-le`, `st-de`, `st-im`, `st-wa`, `st-da`, `st-su`).

The sample is marked `data-esds-preview-mode="design-system"` and the DOM is
bounded by construction (~30 elements, asserted ≤ 64 in tests). The scope is
preview-local: nothing leaks outside the preview subtree.

### 2. Honest fallbacks

- **No payload / invalid payload:** the previous role-swatch grid (all 30
  IDs, `data-esds-role-count="30"`) is retained and now explicitly labeled
  `data-esds-preview-mode="role-swatches"` with a visible note
  (`RU.previewSwatchFallback`: «Компактный просмотр ролей — полные данные
  палитры отсутствуют»). No design system is fabricated from swatches.
- **Background records:** unchanged from the prior cycle — production render
  plan for full payloads, `data-esds-bg-source="legacy-solid"` labeled solid
  fallback for simplified legacy data.

### 3. Repository payload gate closed

`createPalette` and `createBackground` accepted a `payload` without running
the V2 validators, while `update` and package import validated. Both create
paths now reject invalid payloads with `PALETTE_PAYLOAD_INVALID` /
`BACKGROUND_PAYLOAD_INVALID`, so an unstyleable payload cannot enter the
library through any path (create, update, import, or readback).

## Evidence

- `npx vitest run tests/unit/gallery/design-system-preview.test.ts` — 4
  behavioral tests: full-payload design system (parts, scoped CSS variables,
  callout contract selector, table without fills), bounded DOM (≤ 64 nodes),
  labeled swatch fallback for payload-less records, and repository-boundary
  rejection of an invalid payload.
- Existing gallery suite (`albums-and-selection.test.ts`) still passes; the
  large-preview mount contract is unchanged.

## Consequences

- Palette previews now show what the palette actually styles, derived from
  the same pipeline that produces the applied stylesheet — preview and
  application cannot drift.
- Swatch-only records are visually honest about their reduced data.
- Payload integrity is enforced at every repository entry point.
