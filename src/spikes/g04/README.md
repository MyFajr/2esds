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
