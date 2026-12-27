## Lifecycle

This project follows the lifecycle in [LIFECYCLE.md](LIFECYCLE.md) (skill
`lifecycle-gates`). These rules hold whether or not the skill is loaded:

- Non-routine work (a feature, a migration, a major dependency, a release, a removal)
  belongs to an initiative in LIFECYCLE.md. Name it before starting, or open one at S1.
- Never write `approved:` or `closed:` without the user's explicit yes, quoted in `basis:`. One yes
  to a change and its outcome covers that initiative's gates up to the outcome, and no further.
  "Go on" is not approval of a gate.
- A stage moves in one change: the gate, the keys and `stage:` together, after
  `lifecycle-check --run` passes. Predicates are outside instruments, never `true`.
- The project's check runs the lifecycle check; a finding blocks like a failing test.
