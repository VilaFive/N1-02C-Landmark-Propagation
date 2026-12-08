#!/usr/bin/env node
import {createHash} from "node:crypto";
import {readFile, writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";

const dir = new URL(".", import.meta.url);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const protocolBytes = await readFile(new URL("p3-synthetic-protocol.json", dir));
const protocol = JSON.parse(protocolBytes.toString("utf8"));
const generatorBytes = await readFile(new URL("validation-fixtures.mjs", dir));
for (const split of ["dev", "held_out_test"]) {
  const config = protocol[split];
  const manifest = {
    schema: "vf046-p3-synthetic-split-manifest-v1",
    split: config.split,
    status: split === "dev" ? "development" : "locked_not_run",
    must_not_be_used_for_selection: split !== "dev",
    fixture_version: protocol.fixture_version,
    generator: "validation-fixtures.mjs",
    generator_sha256: hash(generatorBytes),
    protocol_sha256: hash(protocolBytes),
    seeds: config.seeds,
    cases: config.cases.map(item => ({fixture_id: item.id, difficulty: item.difficulty, family: item.group,
      scenario: item.scenario, dimensions: {width: item.scenario.width ?? 512, height: item.scenario.height ?? 384},
      frames: 2, visibility_policy: "eligible from synthetic target observability; scorer-only"})),
    long_sequence: config.long_sequence,
    created_before_tracking: true,
  };
  const datasetDescription = JSON.stringify({split: manifest.split, fixture_version: manifest.fixture_version,
    generator_sha256: manifest.generator_sha256, protocol_sha256: manifest.protocol_sha256,
    seeds: manifest.seeds, cases: manifest.cases, long_sequence: manifest.long_sequence});
  manifest.dataset_sha256 = hash(datasetDescription);
  const output = new URL(`synthetic_${split === "dev" ? "dev" : "test"}_manifest.json`, dir);
  await writeFile(output, `${JSON.stringify(manifest, null, 2)}\n`, {flag: "wx"});
  console.log(JSON.stringify({split: manifest.split, output: fileURLToPath(output), cases: manifest.cases.length,
    seeds: manifest.seeds, dataset_sha256: manifest.dataset_sha256}));
}
