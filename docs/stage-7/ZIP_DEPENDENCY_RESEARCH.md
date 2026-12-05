# ZIP dependency research (Stage 7.5)

**Status:** Binary ZIP adapter **BLOCKED** pending owner package-policy decision.  
**Logical package format:** implemented (`package-format.ts`) with manifest, paths, sizes, integrity hashes.

## Constraints

- No new dependency without separate owner authorization.
- Android-compatible Obsidian plugin runtime (no Node `fs` / Electron-only APIs).
- Prefer zero-dependency or already-approved libraries.

## Candidate approaches (not approved)

| Option                       | Notes                                                                       |
| ---------------------------- | --------------------------------------------------------------------------- |
| Logical JSON package only    | **Active** — full payload + manifest; suitable for plugin data and tests    |
| `fflate` (if approved)       | Small pure-JS inflate/deflate; would still need ZIP structure layer         |
| Custom store-only ZIP writer | Possible without deflate for STORE method; larger files; more code to audit |
| Obsidian vault folder export | Directory of JSON files instead of ZIP — alternative exchange format        |

## Owner decision needed

Approve one of: (1) remain on logical JSON package, (2) authorize a specific ZIP library, (3) authorize STORE-only minimal ZIP implementation in-tree.

Until then `zipContainerStatus().implemented === false`.

## Integrity token

Package entries use FNV-1a `integrityToken` (not cryptographic SHA-256). Binary ZIP remains blocked pending owner package policy.
