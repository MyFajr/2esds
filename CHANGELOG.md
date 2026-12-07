# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] — 2026-12-07

### Changed

- Prepare a versioned post-integration release from the current default branch.
- Synchronize `package.json`, `package-lock.json`, `manifest.json`, and `versions.json` at version 0.1.1.
- Update repository documentation to reflect the MIT license and current release status.

### Fixed and hardened

- Include the post-integration platform compatibility and popout-window safety fixes.
- Include idempotent teardown coverage and ZIP entry-name fuzz tests.
- Include the dependency remediation recorded in the merged audit PRs.

### Validation status

- The tag-triggered release workflow reruns typecheck, lint, formatting, tests, production build, and package validation before creating the draft release.
- Obsidian Desktop and Android runtime smoke tests: **not yet verified**; owner testing is required after installation.
- Accessibility host QA and performance measurements: **not measured**.
- Production parser / CM6 semantic decorations remain deferred pending ADR-002 acceptance.

### Installation

Copy `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/2esds/`, then enable **2ESDS** in Obsidian Settings → Community plugins.

## [0.1.0] — 2026-12-06

### Added

- Stage 1–7 foundation integration on default branch.
- Semantic catalog: 30 approved semantic class IDs across five groups.
- Palette and Background library models, validation, and catalog bridge.
- Styling / appearance engine (render plan, stylesheet injection, reading-view adapter).
- Stage 6 UI foundation: shared tokens, primitives, navigation, selection model, action registry and dispatcher.
- Stage 7 persistence: library repository, migrations, JSON I/O, ZIP container (STORE/DEFLATE), backup/restore, package import/export, activity log, operation journal, startup recovery.
- Production esbuild build (`main.js`), scoped `styles.css`, quality CI gate (typecheck, lint, format, tests, build).

### Known limitations at that point

- Obsidian Desktop and Android host runtime smoke tests: **not verified**.
- Accessibility host QA (TalkBack / full keyboard) and performance measurements: **not measured**.
- The project was unlicensed at the 0.1.0 tag; MIT licensing was adopted in a subsequent change.
- Production parser / CM6 semantic decorations await ADR-002 acceptance.

### Notes

- The 0.1.0 tag points to an earlier commit and does not contain the later post-integration audit fixes.
- Manual install: place `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/2esds/`.
