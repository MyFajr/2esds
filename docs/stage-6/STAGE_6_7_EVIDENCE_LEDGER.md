# Stage 6.7 evidence ledger

**Branch:** `feature/stage-6-7-integration-qa`  
**Code SHA:** see CI / final report  
**Environment:** CI / local Node (no Obsidian host)

| ID           | Requirement                               | Command / test                              | Result   | Status          |
| ------------ | ----------------------------------------- | ------------------------------------------- | -------- | --------------- |
| E-INT-01     | Nav → catalog path                        | `tests/integration/stage6-pipeline.test.ts` | PASS     | VERIFIED        |
| E-INT-02     | Selection snapshot vs page                | same                                        | PASS     | VERIFIED        |
| E-INT-03     | Editor preview non-mutation               | same                                        | PASS     | VERIFIED        |
| E-INT-04     | Stage 7 actions hidden                    | same                                        | VERIFIED |
| E-INT-05     | Bulk OperationReport                      | same (Wave 14)                              | PASS     | VERIFIED        |
| E-INT-06     | Stale query detection                     | same (Wave 14)                              | PASS     | VERIFIED        |
| E-LC-01      | Nav unsubscribe                           | lifecycle suite                             | PASS     | VERIFIED        |
| E-XC-01      | 30 IDs / 121 actions / 13 profiles / G-07 | invariant suite                             | PASS     | VERIFIED        |
| E-UI-01      | Button `data-esds-icon` from G-07         | code + shared-ui                            | present  | VERIFIED (attr) |
| E-RT-DESKTOP | Obsidian Desktop runtime                  | —                                           | not run  | NOT VERIFIED    |
| E-RT-ANDROID | Obsidian Android runtime                  | —                                           | not run  | NOT VERIFIED    |
| E-A11Y       | TalkBack / keyboard host                  | —                                           | not run  | NOT VERIFIED    |
| E-PERF       | Catalog/search/scroll measurements        | —                                           | not run  | NOT MEASURED    |
