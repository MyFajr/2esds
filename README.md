# 2ESDS

**2ESDS** is an Obsidian plugin for professional semantic styling of educational notes.

> **Current status:** Stage 4 core is present; Stage 6.1 UI Foundation (shared tokens/primitives) is on `feature/stage-6-ui-foundation`.
> CI quality gate (typecheck, lint, formatting, tests, production build) must pass on the feature branch — see workflow runs for the exact commit.
> Runtime behaviour in a real Obsidian vault (Desktop and Android) is **not verified yet**.

## Goals (roadmap overview)

- Centralised catalogue of semantic classes for educational content
- Palette system that maps semantic meaning to visual parameters
- Appearance engine that applies styles without polluting ordinary notes
- Safe storage and exchange of palettes
- Support for Obsidian Desktop and Android

## Development

See [docs/development/setup.md](docs/development/setup.md) for Node/npm requirements, install steps and scripts.

Quick start:

```bash
npm ci
npm run check   # typecheck + lint + format + test + build
npm run dev     # watch mode
```

## Architecture

See [docs/architecture/overview.md](docs/architecture/overview.md).

Key principle: **modular monolith** with clear dependency direction:

`main → app → features → core`

Platform and infrastructure adapters are composed at the application boundary.

## License

Source is currently unlicensed (private development). A licence decision will be recorded before public release.
