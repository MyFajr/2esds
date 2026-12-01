# Development setup

## Requirements

- **Node.js** 24 LTS — exact version pinned in `.nvmrc` (currently `24.23.0`). Minimum accepted: Node 22 (`engines` field).
- npm (comes with Node).

## Install

```bash
git clone https://github.com/MyFajr/2esds.git
cd 2esds
git checkout foundation/phase-1-project-foundation   # or the current working branch
npm ci
```

## Scripts

| Command                | Purpose                                        |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | esbuild watch mode                             |
| `npm run build`        | production build → `main.js`                   |
| `npm run typecheck`    | `tsc --noEmit`                                 |
| `npm run lint`         | ESLint                                         |
| `npm run format`       | Prettier write                                 |
| `npm run format:check` | Prettier check                                 |
| `npm run test`         | Vitest (single run)                            |
| `npm run test:watch`   | Vitest watch                                   |
| `npm run check`        | typecheck + lint + format:check + test + build |

`npm run check` stops on the first failure and returns a non-zero exit code.

## Loading the plugin in Obsidian

1. Run `npm run build`.
2. Copy `main.js` and `manifest.json` into a **test vault**:

    ```
    <TestVault>/.obsidian/plugins/2esds/
    ```

3. Open the test vault in Obsidian, enable community plugins, enable **2ESDS**.
4. Confirm the plugin loads without console errors and can be disabled cleanly.

Do **not** install into your primary personal vault during development.

## Android

The foundation does not call Node/Electron APIs. Full runtime verification on an Android device is still required when feature code is added.
