## Stage 2 pointers

- Stage 2 docs live in `docs/phase-2/` (`WORKLOG.md` is the resumable state; the owner adds the full Stage 2 specification document there).
- The semantic catalog's single executable source of truth is `src/core/semantic-classes/`; `docs/phase-2/semantic-catalog.md` documents it and the tests pin it.
- The note markup format is an open decision: `docs/architecture/decisions/002-semantic-markup-format.md` (PROPOSED). Do not fix any note syntax or per-class scope in code until that ADR is ACCEPTED and the owner approves.
- Combination statuses are `UNDECIDED` for every pair (`docs/phase-2/combination-matrix.md`); never treat them as allowed.
