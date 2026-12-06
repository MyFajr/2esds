# Owner decisions required for Stage 4

Short list. Each item has concrete options and consequences.

## D1. Stage 3 Extension branch as normative contract

**Question:** Is branch `docs/phase-3-effects-builder-spec` (Palette Schema v2, Background Schema v1, Effect Registry Contract, ADR-007/008/009) the approved Stage 3 contract set for Stage 4?

| Option                             | Consequence                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **A. Yes — use as-is**             | Stage 4 implements validators and engines against these documents. Residual risk only if later changes appear on the branch. |
| B. Yes, after merge to `main`      | Same as A, but wait for merge + pin commit SHA.                                                                              |
| C. No — different contracts apply  | Stage 4 stays blocked until the correct documents are pointed out.                                                           |
| D. Partial — use only some of them | Specify which; Stage 4 will follow the explicit list.                                                                        |

**Recommendation:** A or B. Documents are marked “Accepted for Stage 3 Extension”.

## D2. ADR-002 (inline semantic markup)

**Owner clarification (2026-12-02):**

- The `:::` syntax belongs to the flashcard markup workflow and is not an ESDS semantic-block syntax.
- Block structures use native Obsidian Callouts only; no fenced divs or custom block delimiters.
- The inline bracketed-span proposal remains a candidate only. ADR-002 stays PROPOSED until the inline prototype is tested in Obsidian Desktop and Android.
- Production parser and Live Preview CM6 semantic decorations remain deferred until ADR-002 is ACCEPTED.

**Consequence:** Stage 4 may style already-resolved `st-*` classes and preserve native Obsidian Callouts, but must not parse `:::` or invent a new block syntax.

## D3. Stage 2 PR #10 and matrix UNDECIDED pairs

**Question:** Treat current matrix (32 ALLOWED, 352 UNDECIDED) as binding for Stage 4 styling decisions?

| Option                                                     | Consequence                                            |
| ---------------------------------------------------------- | ------------------------------------------------------ |
| **A. Yes — UNDECIDED = not allowed for automatic styling** | Stage 4 never auto-applies styles for UNDECIDED pairs. |
| B. Owner will publish a revised matrix first               | Stage 4 waits for the new matrix.                      |
| C. Treat UNDECIDED as allowed for styling experiments      | Violates Stage 2/4 rules; not recommended.             |

**Recommendation:** A.

## D4. Proceed with pure core implementation now?

**Question:** While D1–D3 are pending, may Stage 4 implement pure TypeScript validators / render-plan / engines against the Extension-branch schemas (no Obsidian adapters yet)?

| Option                        | Consequence                               |
| ----------------------------- | ----------------------------------------- |
| **A. Yes**                    | Fast progress on 4.1–4.3; adapters later. |
| B. Wait for explicit D1 = A/B | Zero schema risk; slower.                 |

**Recommendation:** A, with schemas referenced by branch+path+SHA and easy to swap if owner chooses otherwise.
