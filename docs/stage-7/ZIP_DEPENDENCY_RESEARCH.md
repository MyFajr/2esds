# Stage 7 ZIP implementation status

**Status: implemented in the current branch; no external ZIP dependency was added.**

The current implementation is in `src/features/persistence/zip-container.ts`.

## Implemented behavior

- ZIP writer supports STORE and DEFLATE (method 8).
- DEFLATE uses the browser `CompressionStream("deflate-raw")` API when available; STORE is used when compression is unavailable or does not reduce the payload.
- ZIP reader supports STORE and DEFLATE through `DecompressionStream("deflate-raw")`.
- CRC-32, compressed/uncompressed sizes, entry boundaries, paths, and archive budgets are checked before accepting entries.
- New package manifests use SHA-256 integrity tokens. The parser retains legacy FNV-1a-32 read compatibility.
- Nested ZIP inspection shares the archive budget and enforces a maximum nesting depth.

## Enforced limits

- Compressed archive: 50 MiB.
- Total uncompressed content: 150 MiB.
- Entries: 10,000.
- Nested archive depth: 3.

## Verification present in the repository

- `tests/unit/persistence/zip-container.test.ts` covers UTF-8 round trips, SHA-256 packages, DEFLATE round trips, tamper rejection, nested archives, shared budgets, depth limits, and truncated archives.
- `zipContainerStatus()` reports STORE + DEFLATE support.
- No ZIP package was added to `package.json` or the lockfile.

## Remaining limits — not a Stage 7 PASS claim

- The archive is still assembled/read as a complete `Uint8Array`; chunked compression does not make the entire file workflow end-to-end streaming.
- The file picker reads the selected file into memory before decoding.
- Desktop and Android WebView runtime compatibility, large-file heap usage, and real-device performance have not been verified in this repository session.
- DEFLATE import requires `DecompressionStream("deflate-raw")`; STORE remains the portable export fallback when compression is unavailable.

Do not describe the ZIP implementation as blocked or as requiring an external dependency. The remaining work is host-runtime and memory verification, not dependency selection.

## Repository formatting

The Stage 7 changes use the repository's existing Prettier configuration. No formatter configuration or dependency was changed.

The ZIP payload manifest now carries palette/background preferences, trash records, and activity history alongside record and recents entries. The package SHA-256 state-integrity token validates this full state on import.

## Storage coordination

The plugin-data envelope is now version 2. Each committed write carries a SHA-256-protected generation number; writes are serialized per host and sessions compare their expected generation before saving. Obsidian's external-settings-change hook marks the active session read-only until reload when Sync or another external writer changes plugin data. This is a fail-closed guard, not a claim of a cross-device atomic transaction.

The unit suite includes DEFLATE round-trip and nested-archive cases. Those tests are separate from the still-required Obsidian desktop and Android WebView runtime checks.

The repository's existing Prettier configuration is used for source normalization; no formatter dependency or configuration was added.

## Bounded ZIP working set

The ZIP writer now serializes and compresses one record at a time into a bounded growable output buffer. The decoder validates local ranges first, then inflates and parses each record on demand instead of retaining a map of every expanded payload. STORE entries are copied on demand so the bytes checked by CRC/SHA cannot be changed through the caller's input buffer.

Enforced limits: 50 MiB per archive, 150 MiB total uncompressed content across the complete nested tree, 10,000 entries, nesting depth 3, and 32 MiB total retained nested-ZIP payload bytes. There is no 16 MiB per-Palette, per-Background, per-category or other object-record payload cap: individual object records consume the shared 150 MiB total budget. A separate 16 MiB cap applies only to ZIP metadata entries (manifest and recents), whose bounded size prevents oversized metadata structures.

The decoder reads one object record at a time, but the file workflow still retains the complete source archive (up to 50 MiB), and a single record may approach the remaining 150 MiB decompressed-tree budget. Nested ZIP payloads have their own 32 MiB retained-buffer ceiling, and those bytes also count toward the 150 MiB tree budget. The encoder serializes/compresses records sequentially into a growable output capped at 50 MiB; it does not impose a separate 16 MiB object-record cap. These are code-enforced byte ceilings, not a measured JavaScript heap or Android benchmark. Parsed objects, temporary JSON strings, compression buffers and GC/runtime overhead are additional; peak heap usage has not been measured. Obsidian desktop and Android WebView runtime checks remain outstanding.

The formatting normalization is committed in `26c2b1833e886cd6f027383c49f2b7f4a0f85e41`; the temporary formatter job has been removed from the normal CI workflow.


## Canonical boundary regression coverage

The ZIP test matrix also checks the configured ceilings at their exact value and at +1 where a direct fixture is practical: archive input size (50 MiB), declared decompressed-tree size (150 MiB), aggregate entry count (10,000), and retained nested-ZIP payload bytes (32 MiB). The 150 MiB hostile fixtures use DEFLATE method headers so they reach the decompressed-budget check rather than failing earlier on STORE size consistency. Depth coverage accepts the third archive level and rejects a fourth.

These unit tests exercise the codec's byte-budget gates; they do not prove that a 150 MiB object can be processed safely on every Obsidian Desktop or Android WebView heap. Real-host performance and memory validation remain separate acceptance gates.
