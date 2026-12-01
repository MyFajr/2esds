# 2ESDS

**2ESDS** is an Obsidian plugin for professional semantic styling of educational notes.

> **Current status:** Phase 1 — project foundation.
> The CI quality gate (typecheck, lint, formatting, tests, production build) passes on this branch: see the workflow runs for the exact commit. Feature modules (semantic classes, palettes, appearance engine, settings UI) are planned for later stages and are **not** implemented.
> Runtime behaviour in a real Obsidian vault (Desktop and Android) is **not verified yet** — manual smoke tests are still pending and must not be described as done until recorded.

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
