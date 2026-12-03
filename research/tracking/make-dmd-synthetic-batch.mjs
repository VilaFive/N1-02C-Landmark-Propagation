// Create a synthetic-only batch fixture in the DMD 04_tracking directory shape.
import {createHash} from "node:crypto";
import {mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {join, resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {encodePngRgb} from "../lead-handoff/prototype/png.mjs";
import {makeValidationPair} from "./validation-fixtures.mjs";

const FIXTURES = [
  {sequence: "S01", firstOriginal: 3900, seed: 46101, transform: frame => ({dx: frame * 0.18, dy: frame * 0.06})},
  {sequence: "S02", firstOriginal: 690, seed: 46102, transform: frame => ({dx: frame * 0.12, dy: frame * 0.1, angle: frame * 0.0004})},
];
const WIDTH = 256, HEIGHT = 192;

export async function createSyntheticBatch(outputRoot) {
  const root = resolve(outputRoot);
  await mkdir(join(root, "input", "reviewed_seed"), {recursive: true});
  const mapping = ["sequence_id,cvat_frame_index,original_frame,filename,width,height,png_sha256"];
  const statuses = ["sequence_id,original_frame,review_status,reviewer,reviewed_at,revision,seed_sha256"];
  await writeFile(join(root, "README.vi.md"), "Synthetic-only 04_tracking fixture. Guideline VF50-BP1. No DMD images, human-reviewed annotations, or gold.\n", {flag: "wx"});
  for (const spec of FIXTURES) {
    await mkdir(join(root, "input", spec.sequence), {recursive: true});
    let seed = null;
    for (let index = 0; index < 120; index++) {
      const transform = spec.transform(index);
      const fixture = makeValidationPair({
        name: `dmd-offline-${spec.sequence}-${index}`,
        group: "synthetic-translation",
        width: WIDTH,
        height: HEIGHT,
        texture: "face-proxy",
        points: "face-proxy",
        transform,
      }, spec.seed);
      if (index === 0) {
        seed = fixture.input.seed.faces[0].points.map(point => ({
          semantic_id: point.semanticId,
          x: point.position?.x ?? null,
          y: point.position?.y ?? null,
          visibility: point.visibility,
        }));
      }
      const png = encodePngRgb(fixture.input.next.rgba, WIDTH, HEIGHT);
      const filename = `frame_${String(spec.firstOriginal + index).padStart(6, "0")}.png`;
      await writeFile(join(root, "input", spec.sequence, filename), png, {flag: "wx"});
      mapping.push([spec.sequence, index, spec.firstOriginal + index, filename, WIDTH, HEIGHT, createHash("sha256").update(png).digest("hex")].join(","));
    }
    const seedObject = {
      schema: "vf50",
      sequence_id: spec.sequence,
      frame_index: spec.firstOriginal,
      image_id: `frame_${String(spec.firstOriginal).padStart(6, "0")}.png`,
      object_id: "synthetic-driver",
      width: WIDTH,
      height: HEIGHT,
      points: seed,
      review_status: "synthetic_fixture",
      guideline: "VF50-BP1",
      revision: "synthetic-reviewed-seed-r1",
    };
    const seedBytes = `${JSON.stringify(seedObject, null, 2)}\n`;
    await writeFile(join(root, "input", "reviewed_seed", `${spec.sequence}.json`), seedBytes, {flag: "wx"});
    statuses.push([spec.sequence, spec.firstOriginal, "synthetic_fixture", "", "", seedObject.revision, createHash("sha256").update(seedBytes).digest("hex")].join(","));
  }
  await writeFile(join(root, "mapping.csv"), `${mapping.join("\n")}\n`, {flag: "wx"});
  await writeFile(join(root, "annotation_status.csv"), `${statuses.join("\n")}\n`, {flag: "wx"});
  const groupSizes = [5, 5, 4, 8, 8, 12, 8];
  let firstId = 0;
  const taxonomy = groupSizes.map((count, index) => {
    const skeleton = {name: `synthetic-skeleton-${index + 1}`, type: "skeleton", sublabels: []};
    for (let offset = 0; offset < count; offset++) skeleton.sublabels.push({name: String(firstId++)});
    return skeleton;
  });
  await writeFile(join(root, "taxonomy_vf50.json"), `${JSON.stringify(taxonomy, null, 2)}\n`, {flag: "wx"});
  const checksumEntries = [];
  const collect = async (directory, prefix = "") => {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) await collect(fullPath, relativePath);
      else if (entry.isFile() && relativePath !== "checksums.sha256") {
        checksumEntries.push(`${createHash("sha256").update(await readFile(fullPath)).digest("hex")}  ${relativePath}`);
      }
    }
  };
  await collect(root);
  checksumEntries.sort();
  await writeFile(join(root, "checksums.sha256"), `${checksumEntries.join("\n")}\n`, {flag: "wx"});
  return root;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = process.argv[2];
  if (!root) throw new Error("Usage: node research/tracking/make-dmd-synthetic-batch.mjs <new-output-dir>");
  const created = await createSyntheticBatch(root);
  console.log(JSON.stringify({status: "created-synthetic-only", batchRoot: created, sequences: 2, frames: 240}));
}
