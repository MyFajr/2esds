# Stage 6.7 evidence ledger (code-level)

**Branch:** `feature/stage-6-7-integration-qa`  
**Code SHA:** filled at publish time  
**Environment:** CI / local Node (no Obsidian host)

| ID           | Requirement                               | Command / test                              | Result   | Status                      |
| ------------ | ----------------------------------------- | ------------------------------------------- | -------- | --------------------------- |
| E-INT-01     | UI→dispatcher→catalog path                | `tests/integration/stage6-pipeline.test.ts` | PASS     | VERIFIED (host-independent) |
| E-INT-02     | Selection snapshot vs page                | same                                        | PASS     | VERIFIED                    |
| E-INT-03     | Editor preview non-mutation               | same                                        | PASS     | VERIFIED                    |
| E-INT-04     | Stage 7 actions hidden                    | same                                        | VERIFIED |
| E-LC-01      | Nav unsubscribe                           | lifecycle suite                             | PASS     | VERIFIED                    |
| E-XC-01      | 30 IDs / 121 actions / 13 profiles / G-07 | invariant suite                             | PASS     | VERIFIED                    |
| E-RT-DESKTOP | Obsidian Desktop runtime                  | —                                           | not run  | NOT VERIFIED                |
| E-RT-ANDROID | Obsidian Android runtime                  | —                                           | not run  | NOT VERIFIED                |
| E-A11Y       | TalkBack / keyboard host                  | —                                           | not run  | NOT VERIFIED                |
| E-PERF       | Catalog/search/scroll measurements        | —                                           | not run  | NOT MEASURED                |
