/**
 * Tests for scripts/lifecycle-check.mjs. Every finding code has a registry that must
 * raise it, and the healthy registries must raise nothing: a check that only ever
 * passes is indistinguishable from one that measures nothing.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { checkEntities, commandOf, parseRegistry } from "../scripts/lifecycle-check.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = JSON.parse(readFileSync(join(ROOT, "model.json"), "utf8"));
const SCRIPT = join(ROOT, "scripts", "lifecycle-check.mjs");

/** A standard product at P2 and one initiative at S4, every gate in place. */
const HEALTHY = `# Lifecycle — example

## Product: Example
- tier: standard
- stage: P2 Build
- problem: teams lose track of which change is in which state
- users: the maintainers of this repository
- evidence: three releases shipped a half-finished change
- scope: a registry and a check
- non-goals: a project-management tool
- success: no release ships an initiative below S4

### Gate P0 → P1
- exit: \`true\`
- approved: 2026-12-01 alice

### Gate P1 → P2
- exit: \`true\` scope agreed
- approved: 2026-12-02 alice

## Initiative I-1: the check
- stage: S4 Verify
- acceptance: every finding code has a failing fixture
- decision: DECISIONS.md #1

### Gate S1 → S2
- exit: \`true\`
- approved: 2026-12-03 alice

### Gate S2 → S3
- exit: \`true\`
- approved: 2026-12-04 alice

### Gate S3 → S4
- exit: \`true\`
- approved: 2026-12-05 bob
`;

/** @param {string} text */
const codes = (text, exists = () => true) =>
  checkEntities(parseRegistry(text), MODEL, exists).map((finding) => finding.code);

describe("healthy registries", () => {
  test("a complete standard registry raises nothing", () => {
    assert.deepEqual(codes(HEALTHY), []);
  });

  test("CRLF line endings parse the same", () => {
    assert.deepEqual(codes(HEALTHY.replaceAll("\n", "\r\n")), []);
  });

  test("a leading byte-order mark does not hide the product", () => {
    assert.deepEqual(codes(`\uFEFF${HEALTHY}`), []);
    assert.equal(parseRegistry(`\uFEFF${HEALTHY}`)[0]?.track, "product");
  });

  test("a backquoted command is recognised, prose is not", () => {
    assert.equal(commandOf("`bun run check` all green"), "bun run check");
    assert.equal(commandOf("bun run check"), undefined);
    assert.equal(commandOf("``"), undefined);
  });

  test("an ASCII arrow is accepted for a gate", () => {
    assert.deepEqual(codes(HEALTHY.replaceAll("→", "->")), []);
  });

  test("a lite gate needs an approval but no predicate", () => {
    const lite = `## Product: Script
- tier: lite
- stage: P1
- problem: renaming files by hand

### Gate P0 → P1
- approved: 2026-12-01 alice
`;
    assert.deepEqual(codes(lite), []);
  });

  test("an initiative inherits the product's tier", () => {
    const entities = parseRegistry(HEALTHY);
    assert.equal(entities[1].keys.has("tier"), false);
    assert.deepEqual(codes(HEALTHY), []);
  });

  test("a fenced example in the prose is not an entry", () => {
    const withExample = `${HEALTHY}
## Notes

\`\`\`markdown
## Initiative X-9: an example
- stage: S9
\`\`\`
`;
    assert.equal(parseRegistry(withExample).length, 2);
    assert.deepEqual(codes(withExample), []);
  });

  test("an HTML comment is not an entry, on one line or across several", () => {
    const withComments = `${HEALTHY}
<!-- - stage: S9 -->
<!--
## Initiative X-9: an example, with a fence that must not open
\`\`\`
- stage: S9
-->
## Initiative I-3: after the comment
- stage: S1 Requirements
`;
    const entities = parseRegistry(withComments);
    assert.deepEqual(
      entities.map((entity) => entity.id),
      ["product", "I-1", "I-3"],
    );
    assert.deepEqual(entities[1].keys.get("stage"), ["S4 Verify"]);
    assert.deepEqual(codes(withComments), []);
  });

  test("keys under a non-gate subsection count neither for the entity nor its last gate", () => {
    const text = `${HEALTHY}\n### Notes\n- stage: S9\n- approved: not a date\n`;
    const initiative = parseRegistry(text)[1];
    assert.deepEqual(initiative.keys.get("stage"), ["S4 Verify"]);
    assert.deepEqual(initiative.gates.at(-1)?.keys.get("approved"), ["2026-12-05 bob"]);
    assert.deepEqual(codes(text), []);
  });
});

describe("every finding code fires on its own failure", () => {
  const cases = [
    ["TIER-MISSING", HEALTHY.replace("- tier: standard\n", "")],
    ["TIER-UNKNOWN", HEALTHY.replace("- tier: standard", "- tier: enterprise")],
    ["STAGE-MISSING", HEALTHY.replace("- stage: S4 Verify\n", "")],
    ["STAGE-UNKNOWN", HEALTHY.replace("- stage: S4 Verify", "- stage: S9")],
    ["STAGE-NAME-MISMATCH", HEALTHY.replace("- stage: P2 Build", "- stage: P2 Launch")],
    ["GATE-ORDER", HEALTHY.replace("### Gate P1 → P2", "### Gate P1 → P3")],
    ["GATE-AHEAD", HEALTHY.replace("- stage: P2 Build", "- stage: P1 Define")],
    ["GATE-UNAPPROVED", HEALTHY.replace("- approved: 2026-12-03 alice\n", "")],
    ["APPROVAL-MALFORMED", HEALTHY.replace("2026-12-05 bob", "2026-02-30 bob")],
    ["APPROVAL-MALFORMED", HEALTHY.replace("2026-12-05 bob", "2026-12-05")],
    ["EXIT-TOO-FEW", HEALTHY.replace("### Gate S3 → S4\n- exit: `true`\n", "### Gate S3 → S4\n")],
    ["EXIT-NOT-COMMAND", HEALTHY.replace("- exit: `true` scope agreed", "- exit: scope agreed")],
    ["GATE-MISSING", HEALTHY.replace("- stage: S4 Verify", "- stage: S5 Release")],
    ["KEY-MISSING", HEALTHY.replace("- non-goals: a project-management tool\n", "")],
    [
      "CLOSED-MALFORMED",
      HEALTHY.replace("- stage: S4 Verify", "- stage: S4 Verify\n- closed: 2026-12-10 alice"),
    ],
    ["DUPLICATE-ID", `${HEALTHY}\n## Initiative I-1: again\n- stage: S1\n`],
    ["MULTIPLE-PRODUCTS", `${HEALTHY}\n## Product: Another\n- tier: lite\n- stage: P0\n`],
  ];
  for (const [code, text] of cases) {
    test(code, () => {
      assert.ok(codes(text).includes(code), `expected ${code}, got ${codes(text).join(", ")}`);
    });
  }

  test("ARTIFACT-MISSING, and only for the path that is missing", () => {
    const text = HEALTHY.replace(
      "- decision: DECISIONS.md #1",
      "- decision: DECISIONS.md #1\n- artifact: present.md\n- artifact: `absent.md`",
    );
    const findings = checkEntities(parseRegistry(text), MODEL, (path) => path === "present.md");
    assert.deepEqual(
      findings.map((finding) => [finding.code, finding.message]),
      [["ARTIFACT-MISSING", 'artifact "absent.md" does not exist']],
    );
  });

  test("approval follows the model: people decide S1, S2 and S4, predicates carry S3", () => {
    const mechanical = HEALTHY.replace("- approved: 2026-12-05 bob\n", "");
    assert.deepEqual(codes(mechanical), [], "a standard S3 → S4 needs no approval");
    const design = mechanical.replace("- approved: 2026-12-04 alice\n", "");
    assert.deepEqual(codes(design), ["GATE-UNAPPROVED"], "a standard S2 → S3 does");
    const lite = design.replace("- tier: standard", "- tier: lite");
    assert.deepEqual(codes(lite), [], "a lite S2 → S3 does not");
    const critical = codes(mechanical.replace("- tier: standard", "- tier: critical"));
    assert.equal(critical.filter((code) => code === "GATE-UNAPPROVED").length, 1);
  });

  test("a gate decided on evidence needs no predicate; a mechanical one does", () => {
    const decided = HEALTHY.replace("### Gate P0 → P1\n- exit: `true`\n", "### Gate P0 → P1\n")
      .replace("- exit: `true` scope agreed\n", "")
      .replace("### Gate S1 → S2\n- exit: `true`\n", "### Gate S1 → S2\n");
    assert.deepEqual(codes(decided), []);
    const mechanical = HEALTHY.replace("### Gate S2 → S3\n- exit: `true`\n", "### Gate S2 → S3\n");
    assert.deepEqual(codes(mechanical), ["EXIT-TOO-FEW"]);
  });

  test("a critical tier requires what standard does, and more", () => {
    const critical = HEALTHY.replace("- tier: standard", "- tier: critical");
    const missing = checkEntities(parseRegistry(critical), MODEL, () => true)
      .filter((finding) => finding.code === "KEY-MISSING")
      .map((finding) => finding.message);
    assert.ok(missing.some((message) => message.includes("`risks:`")));
    assert.ok(missing.some((message) => message.includes("`threat-model:`")));
  });
});

describe("closing an entity", () => {
  const killed = `${HEALTHY.split("## Initiative")[0]}## Initiative I-2: dropped at design
- stage: S2 Design
- acceptance: the import keeps every field
- closed: 2026-12-10 alice the design showed the source format cannot carry the fields

### Gate S1 → S2
- exit: \`false\`
- approved: 2026-12-03 alice
`;

  test("killed before the last stage: only the stages left owe their keys", () => {
    assert.deepEqual(codes(killed), []);
  });

  test("a closed entity's predicates are not run", () => {
    const result = cli(["--run"], project(killed));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /2 predicate\(s\) run/);
  });

  const sunset = `## Product: Old tool
- tier: standard
- stage: P5 Sunset
- closed: 2026-12-20 alice superseded by the new tool
${["P0", "P1", "P2", "P3", "P4"]
  .map(
    (from, index) =>
      `### Gate ${from} → P${index + 1}\n- exit: \`true\`\n- approved: 2026-12-0${index + 1} alice\n`,
  )
  .join("\n")}`;
  const keys = [
    "problem",
    "users",
    "evidence",
    "scope",
    "non-goals",
    "success",
    "verify",
    "mvp",
    "release",
    "docs",
    "licence",
    "support",
    "sunset-trigger",
    "reason",
  ];
  const owed = ["deprecation", "migration", "data", "archive"];
  const withKeys = (list) =>
    sunset.replace("- closed:", `${list.map((key) => `- ${key}: x`).join("\n")}\n- closed:`);

  test("finished at the last stage: that stage owes its keys too", () => {
    const missing = checkEntities(parseRegistry(withKeys(keys)), MODEL, () => true).map(
      (finding) => finding.message,
    );
    for (const key of owed) {
      assert.ok(
        missing.some((message) => message.includes(`\`${key}:\``)),
        key,
      );
    }
    assert.deepEqual(codes(withKeys([...keys, ...owed])), []);
  });

  test("still in the last stage, not closed: its keys are not yet owed", () => {
    assert.deepEqual(codes(withKeys(keys).replace(/- closed: .*\n/, "")), []);
  });
});

/**
 * Run the check. The nested-run flag is cleared unless the caller passes it: these tests
 * may themselves run as a predicate of this repository's LIFECYCLE.md, and a CLI test
 * must see the check as a user would.
 * @param {string[]} args @param {string} cwd @param {Record<string, string>} [env]
 */
function cli(args, cwd, env = { LIFECYCLE_CHECK_RUNNING: "" }) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

/** @param {string} text */
function project(text) {
  const dir = mkdtempSync(join(tmpdir(), "lifecycle-"));
  writeFileSync(join(dir, "LIFECYCLE.md"), text);
  return dir;
}

describe("the command line", () => {
  test("a healthy registry exits 0 and says what it measured", () => {
    const result = cli([], project(HEALTHY));
    assert.equal(result.status, 0, result.stderr);
    assert.match(
      result.stdout,
      /OK — product "Example" at P2 Build, 1 initiative\(s\), 5 gate\(s\)/,
    );
  });

  test("findings exit 1", () => {
    const result = cli([], project(HEALTHY.replace("- approved: 2026-12-03 alice\n", "")));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /GATE-UNAPPROVED/);
  });

  test("no registry exits 2: nothing measured is not a pass", () => {
    const result = cli([], mkdtempSync(join(tmpdir(), "lifecycle-empty-")));
    assert.equal(result.status, 2);
    assert.match(result.stderr, /NO-REGISTRY/);
  });

  test("a registry without a product exits 2", () => {
    const result = cli([], project("# Lifecycle\n\n## Notes\n"));
    assert.equal(result.status, 2);
    assert.match(result.stderr, /NO-PRODUCT/);
  });

  test("--run executes the predicates of passed gates", () => {
    const result = cli(["--run"], project(HEALTHY));
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /5 predicate\(s\) run/);
  });

  test("--run reports a gate whose condition no longer holds", () => {
    const result = cli(
      ["--run"],
      project(HEALTHY.replace("- exit: `true` scope agreed", "- exit: `false`")),
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /PREDICATE-FAILED — product, gate P1 → P2/);
  });

  test("--run inside a predicate is refused, not recursed into", () => {
    const result = cli(["--run"], project(HEALTHY), { LIFECYCLE_CHECK_RUNNING: "1" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /predicates not run \(nested inside a predicate\)/);
  });

  test("a bad argument exits 2", () => {
    for (const args of [["--timeout", "soon"], ["--timeout"], ["--frobnicate"]]) {
      const result = cli(args, project(HEALTHY));
      assert.equal(result.status, 2, args.join(" "));
    }
  });

  test("--run with a shell that cannot run `true` exits 2 instead of failing every gate", () => {
    const result = cli(["--run", "--shell", join(tmpdir(), "no-such-shell")], project(HEALTHY));
    assert.equal(result.status, 2);
    assert.match(result.stderr, /SHELL-UNUSABLE/);
    assert.doesNotMatch(result.stderr, /PREDICATE-FAILED/);
  });

  test("an unreadable model exits 2", () => {
    const dir = project(HEALTHY);
    writeFileSync(join(dir, "model.json"), "{ not json");
    const result = cli(["--model", join(dir, "model.json")], dir);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /MODEL-UNREADABLE/);
  });

  test("--json reports the same findings", () => {
    const result = cli(["--json"], project(HEALTHY.replace("- tier: standard", "- tier: x")));
    assert.equal(result.status, 1);
    const report = JSON.parse(result.stdout);
    assert.equal(report.product, "Example");
    assert.ok(report.findings.some((finding) => finding.code === "TIER-UNKNOWN"));
  });
});

describe("this repository", () => {
  test("its own LIFECYCLE.md passes, with its predicates run", () => {
    // The flag is passed through, not cleared: one predicate runs this suite, and the
    // nested suite must reach this test with the flag set, or it would recurse.
    const result = cli(["--registry", join(ROOT, "LIFECYCLE.md"), "--run"], ROOT, {});
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  });

  test("the registry template passes the check as it ships", () => {
    const template = join(ROOT, "templates", "LIFECYCLE.md");
    const result = cli(["--registry", template], ROOT);
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /at P0 Discover, 0 initiative\(s\), 0 gate\(s\)/);
  });
});
