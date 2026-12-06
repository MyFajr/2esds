# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] — 2026-12-06

### Added

- Stage 1–7 foundation integration on default branch.
- Semantic catalog: 30 approved semantic class IDs across five groups.
- Palette and Background library models, validation, and catalog bridge.
- Styling / appearance engine (render plan, stylesheet injection, reading-view adapter).
- Stage 6 UI foundation: shared tokens, primitives, navigation, selection model, action registry and dispatcher.
- Stage 7 persistence: library repository, migrations, JSON I/O, ZIP container (STORE/DEFLATE), backup/restore, package import/export, activity log, operation journal, startup recovery.
- Production esbuild build (`main.js`), scoped `styles.css`, quality CI gate (typecheck, lint, format, tests, build).
- 428 unit and integration tests passing on CI.

### Known limitations (not defects of this release)

- Obsidian Desktop and Android host runtime smoke tests: **not verified** (deferred to post-release phone check by owner).
- Accessibility host QA (TalkBack / full keyboard) and performance measurements: **not measured**.
- License remains **UNLICENSED**; a licence decision is required before community-directory submission.
- Production parser / CM6 semantic decorations await ADR-002 acceptance.

### Notes

- This is the first tagged release candidate after Stage 1–7 integration (merge commit `138a46d`).
- Manual install: place `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/2esds/`.
