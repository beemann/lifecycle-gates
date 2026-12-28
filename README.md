# Lifecycle Gates

A product lifecycle (PDLC) and a development lifecycle (SDLC) for projects built with
Claude Code. Gates are approved by a person, and a deterministic check keeps the record
honest.

## Why

Projects built with coding agents tend to move from idea to release without a recorded
stage:

- approval is implied rather than given;
- "done" is claimed before an outside instrument agrees;
- launch and retirement are planned only once they are late.

This plugin gives a project three things:

- one registry, `LIFECYCLE.md`;
- a skill that drives the agent through it;
- a check that fails when the record and the rules part ways.

## What is in it

| File                          | What it is                                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `model.json`                  | The lifecycle model: the stages of both tracks, three tiers, which keys each gate owes, where a predicate is required and where a person approves. The single source of truth. |
| `scripts/lifecycle-check.mjs` | A deterministic check of `LIFECYCLE.md` against the model. Zero dependencies; Node 22+ or Bun.                                                                                 |
| `SKILL.md`                    | The skill: the rules, the tracks, the registry format, procedures, an SSDF orientation, anti-patterns.                                                                         |
| `templates/LIFECYCLE.md`      | A starter registry.                                                                                                                                                            |
| `templates/CLAUDE-snippet.md` | The always-on rules for a project's `CLAUDE.md`.                                                                                                                               |

**Product track.** P0 Discover · P1 Define · P2 Build · P3 Launch · P4 Grow · P5 Sunset.

**Initiative track**, for every non-routine change. S1 Requirements · S2 Design ·
S3 Implement · S4 Verify · S5 Release · S6 Operate.

**Tiers.** `lite` · `standard` · `critical`. Requirements add up from tier to tier.

## Install

In Claude Code:

```
/plugin marketplace add beemann/lifecycle-gates
/plugin install lifecycle-gates@lifecycle-gates
```

Then, in a project, ask Claude to adopt the lifecycle, or invoke the skill. To start a
new registry, copy `templates/LIFECYCLE.md` to the repository root.

## The check

```sh
node scripts/lifecycle-check.mjs                 # structure: tiers, stages, gates, keys, artifacts
node scripts/lifecycle-check.mjs --run           # and re-run every passed gate's predicates
node scripts/lifecycle-check.mjs --json          # machine-readable findings
```

Options:

- `--registry <path>`: the registry to check. Default `LIFECYCLE.md`.
- `--model <path>`: the model to check against. Default: the model next to the script.
- `--shell <path>`: a POSIX shell for predicates.
- `--timeout <s>`: per-predicate timeout in seconds. Default 300.

Exit codes:

| Code | Meaning                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 0    | No findings.                                                                                                                        |
| 1    | Findings.                                                                                                                           |
| 2    | Nothing was measured: no registry, no product, an unreadable model, a bad argument, or with `--run` a shell that cannot run `true`. |

An empty registry is not a pass.

To use the check in a project, vendor `model.json` and `scripts/lifecycle-check.mjs`
byte-identically, for example under `tools/lifecycle-gates/`. Run the structural check in
the project's own `check`, and `--run` before approvals and releases.

`--run` executes the commands written in the registry. Treat a `LIFECYCLE.md` from a
contribution you have not reviewed like a script from it. The structural check executes
nothing.

## What it does not do

- It does not judge whether a problem statement is good or a predicate measures the
  right thing.
- It does not prove that an approval was given. Review of the diff does that.
- It is not a project-management tool: no tickets, estimates or assignees.
- It makes no claim of SSDF or any other compliance. `SKILL.md` maps the initiative
  track to NIST SP 800-218 v1.1 for orientation only.

## Development

```sh
node --test tests/*.test.mjs
node scripts/lifecycle-check.mjs --run           # this repository's own LIFECYCLE.md
```

This repository follows its own lifecycle: see [LIFECYCLE.md](LIFECYCLE.md).

## Support

Questions, bugs and proposals go to
[GitHub issues](https://github.com/beemann/lifecycle-gates/issues). Report a security
problem privately instead, through
[GitHub's private vulnerability reporting](https://github.com/beemann/lifecycle-gates/security/advisories/new),
not in an issue.

## Licence

MIT. See [LICENSE](LICENSE).
