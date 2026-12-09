# 2ESDS

**2ESDS** (English Study Design Studio) is an Obsidian plugin for professional semantic styling of educational notes.

> **Current integration line:** `feature/android-gallery-ux`; delivery is tracked by [PR #28](https://github.com/MyFajr/2esds/pull/28) against `delivery/android-installable`.  
> The default branch `foundation/phase-1-project-foundation` is the historical foundation line, not the current integration baseline.  
> Version **0.1.3** — installable candidate; no merge, release or tag is implied.  
> **Last independently verified baseline:** `5a44d999` — CI [48155954295](https://github.com/MyFajr/2esds/actions/runs/48155954295), 859/859 tests across 95 files; Package [48155971199](https://github.com/MyFajr/2esds/actions/runs/48155971199). Later audit commits must be checked on their own exact SHA; historical test counts are not carried forward.  
> **Runtime behaviour in a real Obsidian vault (Desktop and Android): NOT VERIFIED — OWNER-WAIVED / NON-BLOCKING.** Automated CI does not establish physical host behavior.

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
