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

## npm version note (lockfile generated with npm 11)

The committed `package-lock.json` (lockfileVersion 3) is generated with npm 11. npm 10.9.9 (shipped with Node 22) has an arborist bug: `npm install` on this dependency tree can crash with `Cannot read properties of null (reading 'edgesOut')` inside `#loadPeerSet`, even on a clean checkout and without overrides. This is an npm defect, not a project misconfiguration.

- Installing dependencies with `npm ci` works under npm 10.9.9 (this is what CI runs) — do not regenerate the lockfile with npm 10.
- To add, remove, or update a dependency, run the install step with npm 11 (for example `npx -y npm@11 install <pkg>`), verify the result with `npm ci` under the pinned npm 10, and commit the regenerated lockfile.
- After any lockfile change, re-run `npm audit` and the full quality gate (`npm run check:full`) before pushing.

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
