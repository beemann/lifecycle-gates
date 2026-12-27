/**
 * Tests of the model and of what renders it. These are the predicate of the design gate
 * in this repository's LIFECYCLE.md: the model must be complete and consistent, and
 * SKILL.md must say what the model says.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { requiredKeys } from "../scripts/lifecycle-check.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODEL = JSON.parse(readFileSync(join(ROOT, "model.json"), "utf8"));

describe("the model", () => {
  test("every stage a gate can leave says from which tier a person approves it", () => {
    for (const track of Object.values(MODEL.tracks)) {
      for (const stage of track.stages.slice(0, -1)) {
        assert.ok(stage.id in MODEL.gate["approval-from"], stage.id);
        assert.ok(MODEL.gate["approval-from"][stage.id] in MODEL.tiers, stage.id);
      }
    }
  });

  test("tiers are cumulative", () => {
    assert.deepEqual(requiredKeys(MODEL, "P1", "lite"), ["scope", "success"]);
    assert.deepEqual(requiredKeys(MODEL, "P1", "standard"), ["scope", "success", "non-goals"]);
    assert.deepEqual(requiredKeys(MODEL, "P1", "critical"), [
      "scope",
      "success",
      "non-goals",
      "risks",
      "threat-model",
    ]);
  });

  test("every stage in a track has a requires entry for every tier", () => {
    for (const track of Object.values(MODEL.tracks)) {
      for (const stage of track.stages) {
        assert.ok(stage.id in MODEL.requires, `${stage.id} has no requires entry`);
        for (const tier of Object.keys(MODEL.tiers)) {
          assert.ok(Array.isArray(MODEL.requires[stage.id][tier]), `${stage.id}.${tier}`);
        }
      }
    }
  });
});

describe("SKILL.md", () => {
  test("SKILL.md renders the model's tables, unchanged", () => {
    // Compared cell by cell: a formatter may pad a table, but not change what it says.
    /** @param {string} line */
    const cells = (line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim());
    const table = readFileSync(join(ROOT, "SKILL.md"), "utf8")
      .split("\n")
      .filter((line) => line.startsWith("|"))
      .map(cells);
    /** @param {string[]} keys */
    const list = (keys) => (keys.length === 0 ? "—" : keys.map((key) => `\`${key}\``).join(", "));
    /** @type {string[][]} */
    const rows = Object.entries(MODEL.tiers).map(([tier, text]) => [`\`${tier}\``, text]);
    for (const track of Object.values(MODEL.tracks)) {
      const last = track.stages.length - 1;
      for (const [index, stage] of track.stages.entries()) {
        rows.push([stage.id, stage.name, stage.question]);
        const owed = MODEL.requires[stage.id];
        const keys = [list(owed.lite), list(owed.standard), list(owed.critical)];
        rows.push(
          index === last
            ? [`${stage.id} ${stage.name} (closed)`, ...keys, "—", "always"]
            : [
                `${stage.id} ${stage.name}`,
                ...keys,
                MODEL.gate["exit-optional"].includes(stage.id) ? "optional" : "by tier",
                MODEL.gate["approval-from"][stage.id],
              ],
        );
      }
    }
    for (const row of rows) {
      const found = table.some((line) => row.every((cell, at) => line[at] === cell));
      assert.ok(found, `SKILL.md lacks the row: ${row.join(" | ")}`);
    }
  });
});
