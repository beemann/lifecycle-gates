# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). The version of the model (`model.json`) is
the version of the release.

## [Unreleased]

## [0.1.0] - 2026-12-28

### Added

- `model.json`, the lifecycle model:
  - the product track P0–P5;
  - the initiative track S1–S6;
  - the tiers `lite`, `standard` and `critical`;
  - the keys each gate owes;
  - the gates whose predicate is optional;
  - the tier from which a person approves each gate;
  - closing an entity.
- `scripts/lifecycle-check.mjs`, a dependency-free check of `LIFECYCLE.md` against the
  model, with `--run` to re-run the predicates of passed gates and `--json`.
- `SKILL.md`, covering:
  - the rules, including when one approval covers several gates of an initiative;
  - both tracks, rendered from the model and kept equal by a test;
  - the registry format;
  - procedures for starting, passing gates, closing and adopting in an existing
    project;
  - an orientation against NIST SP 800-218 SSDF v1.1;
  - anti-patterns.
- `templates/LIFECYCLE.md` and `templates/CLAUDE-snippet.md`.
- Claude Code plugin and marketplace manifests.
- A self-test workflow on Linux, macOS and Windows, with Node and Bun.
