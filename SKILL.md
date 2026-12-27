---
name: lifecycle-gates
description: Run a project through an explicit product lifecycle (PDLC) and development lifecycle (SDLC), with gates a person approves and a deterministic check that keeps the record honest. Use when starting a project or a non-routine change, when asked which stage something is in or what comes next, before a release, when adopting a lifecycle in an existing repository, or when the user asks to "follow SDLC/PDLC", "add lifecycle gates", "gate this", or runs /lifecycle-gates.
---

# Lifecycle gates

A project keeps one registry, `LIFECYCLE.md`, at its root. It describes:

- one **product**, on the product track (PDLC);
- any number of **initiatives**, each on the initiative track (SDLC).

An entity moves to its next stage only through a **gate**. A gate is passed when it has:

- the exit predicates its tier asks for;
- an approval, where a person decides that gate;
- the keys the model requires.

`scripts/lifecycle-check.mjs` checks all of this against `model.json`. It needs no model and no network. With `--run` it re-runs the predicates of every gate already passed, so a condition that no longer holds shows up as a regression instead of staying a stale claim.

The check does not judge whether a problem statement is good, whether an approval was really given, or whether a predicate measures the right thing. Those stay with people, through review of the diff. The check makes the claims explicit, structured and re-runnable. It does not make them true.

## Rules

These rules apply always, whether or not this skill was invoked.

1. **A person approves; the agent records.**
   - Write `approved:` or `closed:` only from a person's explicit yes, given in the conversation or in a review. Quote it in `basis:`, with what it answered.
   - One yes may pass several consecutive gates of one initiative, as a fast track does for small work. A yes to a request that named the change and its outcome, such as "publish 0.4.1" or "add this setting", covers each gate from where the initiative stands up to that outcome. Record it on each of those gates with the same `basis:`, and only once that gate's predicates pass.
   - A yes never covers a gate past the outcome it named, a closing, or another initiative. Silence, "go on", or a yes to something else is not approval.
   - A yes to "choose and go on" covers only what the question offered. Quote the question as well as the answer.
   - To ask for an approval, name the gates it would cover, what their predicates showed or must show, and what passing them commits to.
2. **Predicates are outside instruments.**
   - An `exit:` is a backquoted command whose result does not depend on the agent's word: a test suite, a build, the project's check, a released tag.
   - Never `true`, `echo`, or a command that only restates the registry.
   - Where the model makes a predicate optional, the approval carries the gate. Leave the predicate out rather than invent one.
3. **One change moves a stage.**
   - The gate block, the keys and the new `stage:` go in together, after `lifecycle-check --run` passes.
   - `stage:` never runs ahead of its gate.
4. **Choose the tier once, on purpose.**
   - Choose it when the entity is created. Changing it later is a recorded decision.
   - Anything that guards security, safety, money or personal data is `critical`.
5. **Not every change is an initiative.**
   - An initiative is work that needs a decision, a release note or more than one pull request: a feature, a migration, a major dependency update, a release, a removal.
   - Bug fixes and routine updates go through the project's normal review.
6. **The check is part of the project's check.**
   - A finding blocks like a failing test.
   - Exit 2 (nothing measured) is a failure, never a pass.

## Tiers

| Tier       | For                                                             | Exit predicates per gate            |
| ---------- | --------------------------------------------------------------- | ----------------------------------- |
| `lite`     | Experiments, scripts and one-off tools. Few gates, no ceremony. | 0                                   |
| `standard` | Products, applications and libraries that other people use.     | at least 1                          |
| `critical` | Anything that guards security, safety, money or personal data.  | at least 1, and every gate approved |

Requirements add up across tiers: `standard` adds to `lite`, and `critical` adds to `standard`. An initiative inherits the product's tier unless it sets its own.

## Product track (PDLC)

| ID  | Stage    | Question                                                                 |
| --- | -------- | ------------------------------------------------------------------------ |
| P0  | Discover | Is there a real problem, for real users, worth solving?                  |
| P1  | Define   | What exactly is in scope, what is not, and how will success be measured? |
| P2  | Build    | Do the initiatives in scope meet their acceptance criteria?              |
| P3  | Launch   | Can someone else obtain, run, understand and get support for it?         |
| P4  | Grow     | Does the success metric move, and what does feedback ask for?            |
| P5  | Sunset   | Can users leave safely, with their data, and is it archived?             |

The table below shows what each gate owes once the entity leaves a stage. A "Predicate" of "by tier" means the gate needs the number of exit predicates its tier sets.

| Leaving            | lite               | standard adds                                             | critical adds           | Predicate | A person approves from |
| ------------------ | ------------------ | --------------------------------------------------------- | ----------------------- | --------- | ---------------------- |
| P0 Discover        | `problem`          | `users`, `evidence`                                       | —                       | optional  | lite                   |
| P1 Define          | `scope`, `success` | `non-goals`                                               | `risks`, `threat-model` | optional  | lite                   |
| P2 Build           | `verify`           | `mvp`                                                     | —                       | by tier   | lite                   |
| P3 Launch          | —                  | `release`, `docs`, `licence`, `support`, `sunset-trigger` | `security-contact`      | by tier   | lite                   |
| P4 Grow            | `reason`           | —                                                         | —                       | optional  | lite                   |
| P5 Sunset (closed) | —                  | `deprecation`, `migration`, `data`, `archive`             | —                       | —         | always                 |

## Initiative track (SDLC)

| ID  | Stage        | Question                                                                            |
| --- | ------------ | ----------------------------------------------------------------------------------- |
| S1  | Requirements | Are the acceptance criteria written and testable?                                   |
| S2  | Design       | Is the design recorded, with alternatives and risks?                                |
| S3  | Implement    | Is the change built with its tests?                                                 |
| S4  | Verify       | Does an outside instrument say it works and nothing healthy broke?                  |
| S5  | Release      | Is it merged, versioned and recorded where users will look?                         |
| S6  | Operate      | Is it watched, and is what it still owes written down where the project keeps debt? |

| Leaving             | lite         | standard adds | critical adds  | Predicate | A person approves from |
| ------------------- | ------------ | ------------- | -------------- | --------- | ---------------------- |
| S1 Requirements     | `acceptance` | —             | —              | optional  | lite                   |
| S2 Design           | —            | `decision`    | `threat-model` | by tier   | standard               |
| S3 Implement        | —            | —             | —              | by tier   | critical               |
| S4 Verify           | `verify`     | —             | `falsifier`    | by tier   | lite                   |
| S5 Release          | —            | `release`     | —              | by tier   | critical               |
| S6 Operate (closed) | —            | —             | —              | —         | always                 |

People decide:

- every product gate;
- what to build (S1);
- its architecture (S2);
- whether it ships (S4).

The mechanical gates (S3, S5) lean on their predicates below `critical`.

Removing a feature is not a stage. It is an initiative of its own, whose acceptance is the removal. Retiring the whole product is P5.

## Closing

An entity closes with `- closed: YYYY-MM-DD <who> <why>`. Closing always needs a person.

- **At the last stage** (P5, S6), closing means the stage is finished. That stage's keys are owed as well.
- **Anywhere else**, closing means the entity was stopped there, killed at a gate. Only the stages it already left owe their keys.

A closed entity's predicates are not run. Its conditions are history, and its code may be gone on purpose.

## Registry format

```markdown
## Product: <name>

- tier: standard
- stage: P2 Build
- problem: <in the user's words>
- users: <who>
- evidence: <what shows the problem is real>
- scope: <what is in>
- non-goals: <what is out>
- success: <a metric and a threshold>

### Gate P0 → P1

- approved: 2026-12-01 <who>
- basis: <where the approval was given>

### Gate P1 → P2

- approved: 2026-12-02 <who>
- basis: <where>

## Initiative I-1: <title>

- stage: S3 Implement
- acceptance: <testable criteria>
- decision: <where the design is recorded>
- artifact: docs/design.md

### Gate S1 → S2

- approved: 2026-12-03 <who>
- basis: <where>

### Gate S2 → S3

- exit: `<command that fails if the design record is gone>` <optional note>
- approved: 2026-12-04 <who>
- basis: <where>
```

How the check reads the registry:

- `## Product: <name>` and `## Initiative <ID>: <title>` start an entity. `### Gate A → B` (or `->`) starts a gate.
- `- key: value` lines carry the data. A key may repeat.
- Any other heading ends the section it is in. Fenced blocks are ignored, so examples in prose are safe.
- `artifact:` paths must exist, relative to the registry.
- `basis:`, `note:` and any other key you add are carried but not checked.

## Procedures

### Start a project

1. Copy `templates/LIFECYCLE.md` to the repository root. Choose the tier with the user.
2. P0 Discover: ask the user for the problem, the users and the evidence. Write their words, not yours. A problem the user cannot state is the finding of P0.
3. Wire the check into the project (see [Wiring the check](#wiring-the-check)). Add `templates/CLAUDE-snippet.md` to the project's `CLAUDE.md`, so the rules hold when this skill is not loaded.

### Pass a gate

1. Fill the keys the stage owes. `lifecycle-check` lists the ones still missing.
2. Write the gate block with its predicates, then run `lifecycle-check --run`.
3. If a person decides this gate, present it:
   - from and to;
   - the stage's question, answered in a line;
   - what the predicates showed;
   - what passing commits to.

   Then ask. Record `approved:` and `basis:` only on an explicit yes. If an earlier yes already covers this gate (rule 1), record that one instead of asking again, and quote it.

4. Move `stage:` in the same change.

### Start an initiative

Open the initiative at S1 when non-routine work begins (rule 5). Give it an id that stays stable, such as the decision number or a short slug. Write its acceptance criteria before the design.

### Adopt in an existing project

Existing work has already passed stages without gates. Record it; do not invent history.

1. Place the product and each live initiative at the stage it is actually in, judged by evidence: releases, decisions, tests.
2. Write a retro gate for every stage already left:
   - use predicates that hold _today_;
   - write a `basis:` that cites the evidence (a commit, a decision, a release).
3. Retro gates need one approval from the user that covers the adoption. Date it the day of adoption. The date records when a person approved, and they approve now.
4. What a stage owes but the project lacks becomes a key with an honest value, such as `none yet, see DEBT X`, or becomes an initiative. Never a placeholder.

## Wiring the check

**Vendoring.** Copy `model.json` and `scripts/lifecycle-check.mjs` byte-identically into one directory, for example `tools/lifecycle-gates/`, and keep `model.json`'s `version` in sight. Alternatively, call the plugin's own copy.

**Every `check`.** Run the structural check:

```sh
node tools/lifecycle-gates/scripts/lifecycle-check.mjs
```

It takes milliseconds and runs no predicates.

**`--run`.** Use it before asking for an approval, and before a release. It executes the predicates, which may be slow.

- A predicate may run the project's check, which runs `lifecycle-check` again. Inside a predicate, `--run` is refused (`LIFECYCLE_CHECK_RUNNING`), so the recursion ends.
- `--run` executes the commands written in the registry. Treat a `LIFECYCLE.md` from a contribution you have not reviewed like a script from it: read it before you run it. The structural check executes nothing.

**Windows.** Predicates are POSIX `sh`.

- The check uses Git for Windows' `bash` where it is installed. A bare `bash` on the PATH is often WSL's launcher, so pass `--shell` if Git's bash is not there.
- A shell that cannot run `true` ends the run with exit 2, not with a list of false failures.

**Exit codes.** 0 = clean; 1 = findings; 2 = nothing measured. Exit 2 covers no registry, no product, an unreadable model, a bad argument, or an unusable shell.

## SSDF orientation

The initiative track is an SDLC. The table maps it against NIST SP 800-218, the Secure Software Development Framework (SSDF), version 1.1, the final version of February 2022. Version 1.2 is an initial public draft of 2025-12-17.

This is orientation, not a compliance claim. SSDF practices are organizational, and most of them live in a project's own toolchain, not in a lifecycle registry.

| SSDF v1.1 practice                                                                                                    | Where it shows up here                                    |
| --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| PO.1 Define Security Requirements for Software Development                                                            | P1 `risks` and `threat-model` (critical); S1 `acceptance` |
| PO.2 Implement Roles and Responsibilities                                                                             | who approves which gate                                   |
| PO.4 Define and Use Criteria for Software Security Checks                                                             | exit predicates; S4 `falsifier` (critical)                |
| PW.1 Design Software to Meet Security Requirements and Mitigate Security Risks                                        | S2 `decision`; S2 `threat-model` (critical)               |
| PW.2 Review the Software Design to Verify Compliance with Security Requirements and Risk Information                  | the S2 approval (standard and up)                         |
| PW.7 Review and/or Analyze Human-Readable Code …; PW.8 Test Executable Code …                                         | S4 `verify` and the gate's predicates                     |
| PS.3 Archive and Protect Each Software Release                                                                        | S5 `release`; P5 `archive`                                |
| RV.1 Identify and Confirm Vulnerabilities on an Ongoing Basis; RV.2 Assess, Prioritize, and Remediate Vulnerabilities | P3 `security-contact` (critical); S6 Operate              |

The following practices are not covered. They belong to the project's toolchain and host:

- PO.3 toolchains;
- PO.5 development environments;
- PS.1 code protection;
- PS.2 release integrity;
- PW.4 reuse;
- PW.5 secure coding;
- PW.6 build configuration;
- PW.9 secure defaults;
- RV.3 root-cause analysis, which can be opened as an initiative of its own.

Version 1.1 has no PW.3; its tasks moved, for example PW.3.1 to PO.1.3.

## Anti-patterns

- **Gate theater.** Predicates that cannot fail, such as `true` or `echo ok`, or predicates that check only that the registry exists.
- **Self-approval.** An `approved:` no yes covers: one the user did not give, or a yes stretched past the outcome it named.
- **Invented history.** Retro gates dated to when the work happened, as if someone had approved then.
- **Registry as tracker.** Tasks, estimates and assignees. The registry holds stages and their evidence; tickets live elsewhere.
- **An initiative per pull request.** Ceremony for routine changes.
- **Stage drift.** `stage:` moved without its gate, or a gate kept after its predicate stopped holding. `--run` shows the second kind.
