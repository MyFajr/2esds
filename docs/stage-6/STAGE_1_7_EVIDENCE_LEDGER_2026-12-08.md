# Stage 1–7 Evidence Ledger (HEAD-bound)

**Branch:** `feature/android-gallery-ux`  
**Purpose:** Traceability for residual closure after full-gap task. Host Android/Desktop runtime remains NOT VERIFIED in this environment.

## Quality gate

| Check            | Result              |
| ---------------- | ------------------- |
| typecheck        | PASS (local)        |
| lint             | 0 errors (local)    |
| tests            | 587 PASS (local)    |
| build / validate | PASS (local)        |
| GitHub Actions   | re-check after push |

## P0 defect closures

| ID          | Defect                                         | Resolution                                       |
| ----------- | ---------------------------------------------- | ------------------------------------------------ |
| BG-LEGACY   | Invented gradient/purple stops without payload | solid `baseColor` only (`background-preview.ts`) |
| CALLOUT-RGB | Hard-coded FAMILY_RGB in core                  | palette.callouts / semantic roles → RGB          |
| ARCH-TRASH  | UI→repository trash                            | `action.category.trash`                          |
| PAGE        | pageSize 12                                    | 50                                               |

## Schema → render consumption

| Field group                                 | Status                                   |
| ------------------------------------------- | ---------------------------------------- |
| semanticRoles (30)                          | Consumed → plan.semanticStyles → CSS     |
| typography                                  | Consumed → structural vars               |
| surfaces / borders / spacing                | Consumed → structural vars               |
| structural (h1–h6 sizes, code, link, quote) | Consumed                                 |
| code bag                                    | Consumed → `--esds-code-*`               |
| mermaid bag                                 | Consumed → host chrome only              |
| callouts                                    | Consumed → Callout CSS                   |
| paletteEffects / accessibility              | Metadata / not CSS-bound (document only) |

## Explicitly not claimed

- Android device acceptance
- Obsidian Desktop host integration evidence
- Token-level syntax highlighter theme (beyond code chrome)
- 32 decorative user Callouts (permanently excluded)

## Artifacts

- ZIP: `dist/2ESDS-Android-install-0.1.2.zip` on branch
- Compare: `delivery/android-installable...feature/android-gallery-ux`
