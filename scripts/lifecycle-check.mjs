#!/usr/bin/env node
/**
 * lifecycle-check.mjs — a deterministic check of a project's LIFECYCLE.md against the
 * lifecycle model (model.json). No model, no network, no dependencies: Node 22+ or Bun.
 *
 * What it checks, for the product and every initiative in the registry:
 *   - the tier and the stage name something the model knows;
 *   - one gate for every stage already left, in order, each carrying the exit predicates
 *     (backquoted commands) its tier asks for, and an approval line where the model says
 *     a person decides that gate;
 *   - a `closed:` line, if any, records who stopped the entity and why;
 *   - the keys the model requires for every stage already left, for the entity's tier;
 *   - every `artifact:` path exists.
 * With `--run` it also executes the exit predicates of every passed gate, so a gate whose
 * condition no longer holds shows up as a regression instead of a stale claim.
 *
 * Exit 0: no findings. Exit 1: findings. Exit 2: nothing was measured (no registry, no
 * product, unreadable model, a bad argument, or with --run a shell that cannot run
 * `true`). An empty registry is not a pass.
 *
 * Usage: node lifecycle-check.mjs [--registry LIFECYCLE.md] [--model model.json]
 *                                 [--run] [--shell <path>] [--timeout <seconds>] [--json]
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const NESTED = "LIFECYCLE_CHECK_RUNNING";

/** @typedef {{ code: string, where: string, message: string }} Finding */
/** @typedef {{ from: string, to: string, line: number, keys: Map<string, string[]> }} Gate */
/**
 * @typedef {{
 *   track: "product" | "initiative", id: string, title: string, line: number,
 *   keys: Map<string, string[]>, gates: Gate[]
 * }} Entity
 */

/**
 * Parse the registry. Headings carry the structure and `- key: value` lines the data.
 * Fenced code blocks and HTML comments (from a line that starts `<!--` to the line that
 * holds `-->`) are skipped, so an example in the prose never parses as an entry.
 * @param {string} text
 * @returns {Entity[]}
 */
export function parseRegistry(text) {
  /** @type {Entity[]} */
  const entities = [];
  /** @type {Entity | undefined} */
  let entity;
  /** @type {Map<string, string[]> | undefined} */
  let target;
  let fenced = false;
  let commented = false;
  // A byte-order mark is what Windows PowerShell 5.1 and some editors write first; left
  // in place it would hide the first heading.
  const lines = text
    .replace(/^\uFEFF/, "")
    .replaceAll("\r\n", "\n")
    .split("\n");
  for (const [index, raw] of lines.entries()) {
    const line = raw.trimEnd();
    const number = index + 1;
    if (commented) {
      if (line.includes("-->")) commented = false;
      continue;
    }
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const opener = line.indexOf("<!--");
    if (opener !== -1 && line.slice(0, opener).trim() === "") {
      commented = !line.includes("-->", opener + 4);
      continue;
    }

    const product = /^## Product:\s*(.+)$/.exec(line);
    const initiative = /^## Initiative\s+([A-Za-z][\w.-]*):\s*(.+)$/.exec(line);
    if (product !== null || initiative !== null) {
      entity = {
        track: product !== null ? "product" : "initiative",
        id: product !== null ? "product" : initiative[1],
        title: product !== null ? product[1].trim() : initiative[2].trim(),
        line: number,
        keys: new Map(),
        gates: [],
      };
      entities.push(entity);
      target = entity.keys;
      continue;
    }
    if (/^#{1,2} /.test(line)) {
      entity = undefined;
      target = undefined;
      continue;
    }
    const gate = /^### Gate\s+(\S+)\s*(?:→|->)\s*(\S+)\s*$/.exec(line);
    if (gate !== null && entity !== undefined) {
      const record = { from: gate[1], to: gate[2], line: number, keys: new Map() };
      entity.gates.push(record);
      target = record.keys;
      continue;
    }
    if (/^#{3,} /.test(line)) {
      target = undefined;
      continue;
    }
    const pair = /^- ([a-z][a-z0-9-]*):\s*(.*)$/.exec(line);
    if (pair !== null && target !== undefined) {
      const values = target.get(pair[1]) ?? [];
      values.push(pair[2].trim());
      target.set(pair[1], values);
    }
  }
  return entities;
}

/**
 * Keys the model requires once an entity has left `stage`, for `tier`. Tiers are
 * cumulative: standard adds to lite, critical to standard.
 * @param {any} model
 * @param {string} stage
 * @param {string} tier
 * @returns {string[]}
 */
export function requiredKeys(model, stage, tier) {
  const order = Object.keys(model.tiers);
  const upTo = order.slice(0, order.indexOf(tier) + 1);
  const table = model.requires[stage] ?? {};
  return upTo.flatMap((name) => table[name] ?? []);
}

/** `YYYY-MM-DD <who>` for an approval; a closure also says why. */
const APPROVAL = /^(\d{4})-(\d{2})-(\d{2})\s+\S/;
const CLOSURE = /^(\d{4})-(\d{2})-(\d{2})\s+\S+\s+\S/;

/** @param {RegExp} form @param {string} value */
function stamped(form, value) {
  const match = form.exec(value);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** @param {string} value */
export function commandOf(value) {
  const match = /^`([^`]+)`(?:\s.*)?$/.exec(value);
  return match === null ? undefined : match[1].trim();
}

/**
 * Check parsed entities against the model. Pure: no file system, no processes.
 * @param {Entity[]} entities
 * @param {any} model
 * @param {(path: string) => boolean} exists
 * @returns {Finding[]}
 */
export function checkEntities(entities, model, exists) {
  /** @type {Finding[]} */
  const findings = [];
  const add = (code, where, message) => findings.push({ code, where, message });
  const products = entities.filter((entity) => entity.track === "product");
  if (products.length > 1) {
    for (const extra of products.slice(1)) {
      add("MULTIPLE-PRODUCTS", `line ${extra.line}`, "a registry describes exactly one product");
    }
  }
  const productTier = products[0]?.keys.get("tier")?.[0];
  const seen = new Set();

  for (const entity of entities) {
    const where = entity.track === "product" ? `product "${entity.title}"` : entity.id;
    if (entity.track === "initiative") {
      if (seen.has(entity.id)) add("DUPLICATE-ID", where, `line ${entity.line} repeats the id`);
      seen.add(entity.id);
    }
    const stages = model.tracks[entity.track].stages;

    const tier =
      entity.keys.get("tier")?.[0] ?? (entity.track === "initiative" ? productTier : undefined);
    if (tier === undefined || tier === "") {
      add("TIER-MISSING", where, "no `tier:` (an initiative inherits the product's)");
      continue;
    }
    if (!(tier in model.tiers)) {
      add(
        "TIER-UNKNOWN",
        where,
        `tier "${tier}" is not one of ${Object.keys(model.tiers).join(", ")}`,
      );
      continue;
    }

    const stageValue = entity.keys.get("stage")?.[0];
    if (stageValue === undefined || stageValue === "") {
      add("STAGE-MISSING", where, "no `stage:`");
      continue;
    }
    const [stageId, ...rest] = stageValue.split(/\s+/);
    const current = stages.findIndex((stage) => stage.id === stageId);
    if (current === -1) {
      add("STAGE-UNKNOWN", where, `stage "${stageId}" is not a ${entity.track} stage`);
      continue;
    }
    const label = rest.join(" ");
    if (label !== "" && label.toLowerCase() !== stages[current].name.toLowerCase()) {
      add(
        "STAGE-NAME-MISMATCH",
        where,
        `${stageId} is "${stages[current].name}", the registry says "${label}"`,
      );
    }

    const closures = entity.keys.get("closed") ?? [];
    if (!closures.every((value) => stamped(CLOSURE, value))) {
      add("CLOSED-MALFORMED", where, "`closed:` must be a real date followed by who and why");
    }
    // Closed at the last stage, the entity has finished that stage as well.
    const finished = closures.length > 0 && current === stages.length - 1;
    const rank = (name) => Object.keys(model.tiers).indexOf(name);

    for (const [position, gate] of entity.gates.entries()) {
      const gateWhere = `${where}, gate ${gate.from} → ${gate.to} (line ${gate.line})`;
      const expectedFrom = stages[position]?.id;
      const expectedTo = stages[position + 1]?.id;
      if (gate.from !== expectedFrom || gate.to !== expectedTo) {
        add(
          "GATE-ORDER",
          gateWhere,
          expectedFrom === undefined || expectedTo === undefined
            ? "a gate past the last stage"
            : `gate ${position + 1} must be ${expectedFrom} → ${expectedTo}`,
        );
      }
      if (position >= current) {
        add("GATE-AHEAD", gateWhere, `the stage is still ${stageId}; this gate is not passed`);
      }
      const approvals = gate.keys.get("approved") ?? [];
      // A stage the model does not list needs a person: the safe default.
      const from = model.gate["approval-from"][gate.from];
      if (approvals.length === 0 && (from === undefined || rank(tier) >= rank(from))) {
        add(
          "GATE-UNAPPROVED",
          gateWhere,
          `a ${tier} entity leaves ${gate.from} only with \`approved: YYYY-MM-DD <who>\``,
        );
      } else if (!approvals.every((value) => stamped(APPROVAL, value))) {
        add("APPROVAL-MALFORMED", gateWhere, "`approved:` must be a real date followed by who");
      }
      const exits = gate.keys.get("exit") ?? [];
      const minimum = model.gate["exit-optional"].includes(gate.from)
        ? 0
        : (model.gate["min-exit"][tier] ?? 0);
      if (exits.length < minimum) {
        add(
          "EXIT-TOO-FEW",
          gateWhere,
          `a ${tier} gate needs at least ${minimum} exit predicate(s)`,
        );
      }
      for (const value of exits) {
        if (commandOf(value) === undefined) {
          add("EXIT-NOT-COMMAND", gateWhere, `exit "${value}" is not a backquoted command`);
        }
      }
    }
    if (entity.gates.length < current) {
      const missing = stages
        .slice(entity.gates.length, current)
        .map((stage, offset) => `${stage.id} → ${stages[entity.gates.length + offset + 1].id}`);
      add("GATE-MISSING", where, `at ${stageId} without a gate for ${missing.join(", ")}`);
    }

    for (const left of stages.slice(0, finished ? current + 1 : current)) {
      for (const key of requiredKeys(model, left.id, tier)) {
        const values = entity.keys.get(key) ?? [];
        if (values.length === 0 || values.every((value) => value === "")) {
          add("KEY-MISSING", where, `left ${left.id} ${left.name} without \`${key}:\` (${tier})`);
        }
      }
    }

    for (const path of entity.keys.get("artifact") ?? []) {
      const clean = path.replace(/^`|`$/g, "");
      if (!exists(clean)) add("ARTIFACT-MISSING", where, `artifact "${clean}" does not exist`);
    }
  }
  return findings;
}

/**
 * Run every exit predicate of every passed gate of every entity not closed. A nested run
 * (a predicate that runs the project's own check, which runs this with --run) is refused
 * rather than recursed into.
 * @param {Entity[]} entities
 * @param {{ cwd: string, shell: string, timeout: number }} options
 * @returns {{ findings: Finding[], ran: number }}
 */
export function runPredicates(entities, options) {
  /** @type {Finding[]} */
  const findings = [];
  let ran = 0;
  for (const entity of entities) {
    // A closed entity's conditions are history: its code may be gone on purpose.
    if ((entity.keys.get("closed") ?? []).length > 0) continue;
    for (const gate of entity.gates) {
      for (const value of gate.keys.get("exit") ?? []) {
        const command = commandOf(value);
        if (command === undefined) continue;
        ran += 1;
        const result = spawnSync(options.shell, ["-c", command], {
          cwd: options.cwd,
          encoding: "utf8",
          timeout: options.timeout * 1000,
          env: { ...process.env, [NESTED]: "1" },
        });
        if (result.error !== undefined || result.status !== 0) {
          const reason =
            result.error !== undefined ? result.error.message : `exit ${String(result.status)}`;
          findings.push({
            code: "PREDICATE-FAILED",
            where: `${entity.id === "product" ? "product" : entity.id}, gate ${gate.from} → ${gate.to}`,
            message: `\`${command}\` failed (${reason}): the gate's condition no longer holds`,
          });
        }
      }
    }
  }
  return { findings, ran };
}

/**
 * Predicates are POSIX sh. $SHELL is not used: it may be fish or zsh, and under Git Bash
 * it is an MSYS path Node cannot start. On Windows a bare `bash` on the PATH is often
 * WSL's launcher in System32, which runs in another file system without the project's
 * tools, so Git for Windows' bash is preferred where it is installed.
 */
function defaultShell() {
  if (process.platform !== "win32") return "/bin/sh";
  const git = join(process.env.ProgramFiles ?? "C:\\Program Files", "Git", "bin", "bash.exe");
  return existsSync(git) ? git : "bash";
}

/**
 * A shell that cannot run `true` would report every predicate as failed: a wall of false
 * regressions. Refusing to run is the honest result.
 * @param {string} shell
 */
function shellWorks(shell) {
  const result = spawnSync(shell, ["-c", "true"], { encoding: "utf8", timeout: 30_000 });
  return result.error === undefined && result.status === 0;
}

/** @param {string[]} argv */
function parseArgs(argv) {
  const options = {
    registry: "LIFECYCLE.md",
    model: join(HERE, "..", "model.json"),
    run: false,
    json: false,
    shell: defaultShell(),
    timeout: 300,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const next = () => {
      index += 1;
      if (argv[index] === undefined) throw new Error(`${flag} needs a value`);
      return argv[index];
    };
    if (flag === "--registry") options.registry = next();
    else if (flag === "--model") options.model = next();
    else if (flag === "--shell") options.shell = next();
    else if (flag === "--timeout") {
      options.timeout = Number(next());
      if (!Number.isFinite(options.timeout) || options.timeout <= 0) {
        throw new Error("--timeout needs a positive number of seconds");
      }
    } else if (flag === "--run") options.run = true;
    else if (flag === "--json") options.json = true;
    else throw new Error(`unknown argument ${flag}`);
  }
  return options;
}

/** @param {string[]} argv */
export function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(`lifecycle-check: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
  const registry = resolve(options.registry);
  if (!existsSync(registry)) {
    console.error(`lifecycle-check: NO-REGISTRY — ${registry} does not exist; nothing measured`);
    return 2;
  }
  let model;
  try {
    model = JSON.parse(readFileSync(options.model, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`lifecycle-check: MODEL-UNREADABLE — ${options.model}: ${reason}`);
    return 2;
  }
  const entities = parseRegistry(readFileSync(registry, "utf8"));
  const product = entities.find((entity) => entity.track === "product");
  if (product === undefined) {
    console.error(`lifecycle-check: NO-PRODUCT — ${registry} has no "## Product:" entry`);
    return 2;
  }
  const base = dirname(registry);
  const findings = checkEntities(entities, model, (path) => existsSync(resolve(base, path)));
  let ran = 0;
  let nested = false;
  if (options.run) {
    if (process.env[NESTED] === "1") {
      nested = true;
    } else if (!shellWorks(options.shell)) {
      console.error(
        `lifecycle-check: SHELL-UNUSABLE — ${options.shell} cannot run \`true\`; ` +
          "pass --shell <a POSIX shell>; no predicate measured",
      );
      return 2;
    } else {
      const result = runPredicates(entities, {
        cwd: base,
        shell: options.shell,
        timeout: options.timeout,
      });
      findings.push(...result.findings);
      ran = result.ran;
    }
  }

  const initiatives = entities.filter((entity) => entity.track === "initiative").length;
  const gates = entities.reduce((sum, entity) => sum + entity.gates.length, 0);
  if (options.json) {
    console.log(
      JSON.stringify(
        {
          version: model.version,
          product: product.title,
          stage: product.keys.get("stage")?.[0],
          initiatives,
          gates,
          predicatesRun: ran,
          nestedRunSkipped: nested,
          findings,
        },
        null,
        2,
      ),
    );
  } else {
    for (const finding of findings) {
      console.error(`lifecycle: ${finding.code} — ${finding.where}: ${finding.message}`);
    }
    const runNote = options.run
      ? nested
        ? ", predicates not run (nested inside a predicate)"
        : `, ${ran} predicate(s) run`
      : "";
    const verdict = findings.length === 0 ? "OK" : `${findings.length} finding(s)`;
    console.log(
      `lifecycle-check: ${verdict} — product "${product.title}" at ${product.keys.get("stage")?.[0] ?? "?"}, ` +
        `${initiatives} initiative(s), ${gates} gate(s)${runNote}`,
    );
  }
  return findings.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
