# G-04 disposable UI spike

**Candidate:** Vanilla TypeScript + native Obsidian API (ItemView, Plugin,
workspace command registration, component-owned DOM events).

## Isolation

- Branch: feature/experiment-g04-vanilla-obsidian-ui-spike
- Base: Stage 4 HEAD ebe4123ec8003caf8aea5d7c176b6c1a9c9bd8ec
- Spike files only: src/spikes/g04/** and tests/spikes/g04/**
- src/main.ts, production lifecycle, core, feature, platform, manifest,
  package metadata, lockfile, build configuration, dependencies and PRs are
  not changed.
- The spike is not imported by the production entry point.
- No Vault, note, Markdown, frontmatter, data.json, settings or persistent
  storage is accessed.

## Questions exercised

1. Can the Obsidian API host a small custom view without a UI framework?
2. Can view construction, command registration and DOM events be owned by
   Obsidian lifecycle APIs?
3. Can the interaction model remain pure TypeScript and independently tested?
4. Can the spike be typechecked/linted/tested by the existing project toolchain
   without adding packages or changing build configuration?

## Deliberate limits

This source-level spike does not claim actual Obsidian rendering, responsive
behaviour, keyboard/screen-reader usability, Android/Desktop compatibility,
or performance. The owner explicitly deferred Android/Desktop runtime QA.
A manual runtime trial would require a separately authorized disposable host
build or installation path; this spike does not alter the production entry.

## CI iteration notes

- Run #113 (commit e4713c6) exposed a TypeScript import-kind error; corrected in commit 3fad5d5.
- Run #114 (commit 3fad5d5) passed typecheck and found lint issues: an API newer than the declared minAppVersion and an unhandled workspace promise. The spike no longer calls revealLeaf and uses sentence-case labels.
- CI run #116 on commit 6499acb2cf647f6dd97faafb48db7ba63766602b completed SUCCESS: dependency installation, typecheck, lint, format check, tests and build all passed. This is automated CI evidence only; it is not an Obsidian runtime/device or performance test.
