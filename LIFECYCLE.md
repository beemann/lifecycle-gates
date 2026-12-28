# Lifecycle — lifecycle-gates

This repository follows its own model. `node scripts/lifecycle-check.mjs --run` checks this
file; the format and the rules are in [SKILL.md](SKILL.md).

## Product: lifecycle-gates

- tier: standard
- stage: P4 Grow
- problem: projects built with coding agents move from idea to release without a recorded stage. Approval is implied rather than given, "done" is claimed before an outside instrument agrees, and launch and retirement are planned only once they are late.
- users: developers and teams who build software with Claude Code and want a lifecycle the agent follows, and a check that holds the record to it. First, the author's own repositories.
- evidence: in the author's repositories, a list of what a project owed silently lacked an item for seven weeks, and launch blockers (the licence, a stale README) surfaced only once publishing was planned.
- scope: a lifecycle model (`model.json`), a registry format (`LIFECYCLE.md`), a deterministic check (`scripts/lifecycle-check.mjs`) and a skill that drives the agent through them (`SKILL.md`), shipped as a Claude Code plugin.
- non-goals: a project-management tool (tickets, estimates, assignees); proof that an approval was given, which is the job of review; a CI service; a claim of SSDF or any other compliance.
- success: within 30 days of the first release, at least two repositories run the check in their own `check` with exit 0, and at least one finding in them pointed at a real gap.
- verify: I-1, the only initiative in scope, meets its five acceptance criteria and is at S6 Operate. Its tests pass on Node 22 and 24 on Linux, macOS and Windows, in CI run 52189613329 on the commit tagged `v0.1.0`.
- mvp: `v0.1.0`, the scope above in full: the model, the registry format, the deterministic check and the skill, as one Claude Code plugin. Nothing in scope was cut to ship it.
- release: `v0.1.0`, an annotated tag on `1b462a7`, and a GitHub release with the 0.1.0 changelog and the install snippet.
- docs: `README.md` (what it is, how to install it, the check, what it does not do, where to get support) and `SKILL.md` (the model, the registry format and the procedures).
- licence: MIT, in `LICENSE` and in both manifests; GitHub detects it as MIT.
- support: GitHub issues on `beemann/lifecycle-gates`, named in the README. A security report goes through GitHub's private vulnerability reporting, enabled on the repository on 2026-12-28.
- sunset-trigger: Claude Code drops support for plugins or skills, or for six months no repository other than this one runs the check in its own `check`.
- note: `support` and `sunset-trigger` are the agent's proposals, accepted with "pokračuj" (chat, 2026-12-28).

### Gate P0 → P1

- approved: 2026-12-27 beemann
- basis: asked for a skill "by which all projects will be built", so that a project follows SDLC and PDLC rules (chat, 2026-12-27)

### Gate P1 → P2

- approved: 2026-12-27 beemann
- basis: answered "ano i s enginem vše s nějvyšší logikou a precizností" (yes, the engine too, everything) to the request to review SKILL.md and model.json and approve the scope, the acceptance criteria and the design of the model (chat, 2026-12-27)

### Gate P2 → P3

- exit: `node --test tests/*.test.mjs` the initiative in scope still meets its acceptance criteria
- approved: 2026-12-28 beemann
- basis: answered "ano P2-P3" (yes, P2 to P3) to the request to pass the product from Build to Launch, which set out the stage's question, what the gate showed (I-1 meets its five acceptance criteria and is at S6 Operate) and what Launch owes before the product leaves it: a release, docs, a licence, a support channel and a sunset trigger (chat, 2026-12-28)

### Gate P3 → P4

- exit: `test "$(git ls-remote https://github.com/beemann/lifecycle-gates "refs/tags/v0.1.0^{}" | cut -f1)" = 1b462a7cc08494c5576686ae9886035d68d3fef6` someone else can obtain the release: the public tag points at the commit CI passed on
- exit: `node scripts/lifecycle-check.mjs --registry templates/LIFECYCLE.md` and run it: the registry a new project starts from passes the check
- approved: 2026-12-28 beemann
- basis: answered "ano" to a message that offered two things: "Brána P3 → P4 u pluginu: stačí napsat „ano P3-P4“ a zapíšu ji." (the gate P3 → P4 of the plugin) and turning on private vulnerability reporting on the three public repositories. An earlier report in the same chat set out what passing commits to: P4 Grow measures the success metric by 2027-01-27 (chat, 2026-12-28)

## Initiative I-1: model, check and skill 0.1.0

- stage: S6 Operate
- acceptance: every finding code has a registry that raises it, and the healthy registries raise none
- acceptance: a project with no registry, no product or an unusable shell exits 2, never 0
- acceptance: the check needs nothing but Node 22+ or Bun, and passes on Linux, macOS and Windows
- acceptance: SKILL.md renders the model's tables unchanged, and a test fails when they drift
- acceptance: this file passes the check with its predicates run
- decision: model.json is the design, with the reason for each rule in its `$comment` fields; SKILL.md carries the rules and procedures built on it
- verify: the tests pass on Node 22 and 24 on Linux, macOS and Windows and the check passes on Bun 1.4.5, with its predicates run and on the template registry; Prettier reports nothing (CI run 52185823244)
- release: `v0.1.0`, an annotated tag on `1b462a7`, created after CI run 52189613329 passed on it, and a GitHub release with the 0.1.0 changelog; a fresh clone of the tag passes the tests on Node 22

### Gate S1 → S2

- approved: 2026-12-27 beemann
- basis: answered "ano i s enginem vše s nějvyšší logikou a precizností" (yes, the engine too, everything) to the request to review SKILL.md and model.json and approve the scope, the acceptance criteria and the design of the model (chat, 2026-12-27)

### Gate S2 → S3

- exit: `node --test tests/model.test.mjs` the model is complete and consistent, and SKILL.md renders it unchanged
- approved: 2026-12-27 beemann
- basis: answered "ano i s enginem vše s nějvyšší logikou a precizností" (yes, the engine too, everything) to the request to review SKILL.md and model.json and approve the scope, the acceptance criteria and the design of the model (chat, 2026-12-27)

### Gate S3 → S4

- exit: `node --test tests/*.test.mjs` the check and the model, with every finding code raised by its own registry

### Gate S4 → S5

- exit: `node scripts/lifecycle-check.mjs --registry templates/LIFECYCLE.md` the registry a new project starts from passes the check
- approved: 2026-12-28 beemann
- basis: one yes that named the change and its outcome: "logicky a precizně nvyber optimalní řešení a pokračuj", answering the question "Co z navržených kroků schvaluješ?", which offered "Zveřejnit plugin lifecycle-gates" ('Public repo beemann/lifecycle-gates, tag v0.1.0 a release (MIT). Ven jde jako veřejná věc; macOS ověří až jeho CI. Doporučuji až po úpravě modelu.') (chat, 2026-12-28). Recorded on each gate whose predicates pass, under rule 1

### Gate S5 → S6

- exit: `test "$(git ls-remote https://github.com/beemann/lifecycle-gates "refs/tags/v0.1.0^{}" | cut -f1)" = 1b462a7cc08494c5576686ae9886035d68d3fef6` the public tag points at the commit CI passed on
- note: the predicate asks git, not the REST API. A fetch to `api.github.com` failed on a macOS runner while the tag existed (CI run 52253433421, attempt 3), and the REST API limits unauthenticated requests per IP, which runners share. The fetch before it called `process.exit()` in its callback, which aborts Node on Windows (a libuv assertion in `src\win\async.c`, exit 127 in bash).
