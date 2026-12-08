# 2ESDS

**2ESDS** (English Study Design Studio) is an Obsidian plugin for professional semantic styling of educational notes.

> **Current status:** Stage 1–7 integrated on default branch `foundation/phase-1-project-foundation`.  
> Version **0.1.3** — post-integration release candidate.  
> CI quality gate (typecheck, lint, formatting, tests, production build) passes on the current default-branch commit.  
> Automated tests: **807 passing in 89 test files** (raw CI log on `676bf23d0178e618a48af8f77873bcc3bcb43411`, run 48075023788).  
> **Runtime behaviour in a real Obsidian vault (Desktop and Android): PHYSICAL HOST RUNTIME NOT VERIFIED — OWNER WAIVED / NON-BLOCKING.** Manual host QA was waived by the owner for this cycle and does not block delivery; automated CI verification (typecheck, lint, formatting, tests, production build) is the enforced quality gate.

## What is included (Stage 1–7)

- Centralised catalogue of 30 approved semantic classes in five groups
- Palette and Background library models with validation
- Appearance / styling engine that applies styles without polluting ordinary notes
- Library UI foundation (navigation, selection, actions, shared components)
- Persistence layer: repository, migrations, JSON I/O, ZIP package (STORE/DEFLATE), backup/restore, import/export
- Production build (`main.js` + `styles.css`) and automated quality gate

## Installation (manual)

Until the plugin is published to the Obsidian Community directory:

1. Create the folder `<vault>/.obsidian/plugins/2esds/`
2. Copy into it: `main.js`, `manifest.json`, `styles.css` (from a [GitHub Release](https://github.com/MyFajr/2esds/releases) or a local production build)
3. Enable **2ESDS** in Obsidian Settings → Community plugins

## Development

See [docs/development/setup.md](docs/development/setup.md) for Node/npm requirements and scripts.

```bash
npm ci
npm run check   # typecheck + lint + format + test + build
npm run dev     # watch mode
```

Node.js ≥ 22 is required (see `.nvmrc`).

## Architecture

See [docs/architecture/overview.md](docs/architecture/overview.md).

Key principle: **modular monolith** with clear dependency direction:

`main → app → features → core`

Platform and infrastructure adapters are composed at the application boundary.

## License

Released under the [MIT License](LICENSE) (SPDX: `MIT`). Copyright © 2026 MyFajr. Third-party bundled code and Obsidian itself remain under their own licenses; the MIT license applies to the 2ESDS project code only.

## Links

- Code: https://github.com/MyFajr/2esds
- Specifications / task tracker: https://github.com/MyFajr/TZ
