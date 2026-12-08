#!/usr/bin/env node
// Create private descriptive reports from authorized P2 diagnostics and a synthetic 120-frame fixture.
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {basename, dirname, isAbsolute, relative, resolve, sep} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {makeValidationPair} from "./validation-fixtures.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sequences = ["S01", "S02"], variants = ["A00", "A10", "A01", "A11"], repeats = ["r1", "r2", "r3"];
const offsets = [1, 10, 30, 60, 90, 119];
const orderedStages = ["input_validation", "rgba_to_gray", "gaussian_pyramid", "coarse_search", "lk_forward", "lk_backward", "fb_check", "output_validation"];
const regions = [[0, 4, "left_eyebrow"], [5, 9, "right_eyebrow"], [10, 13, "nose"],
  [14, 21, "left_eye"], [22, 29, "right_eye"], [30, 41, "outer_lip"], [42, 49, "inner_lip"]];
const csvCell = value => {
  if (value === null || value === undefined) return "";
  const text = typeof value === "object" ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
const csv = rows => `${rows.length ? Object.keys(rows[0]).join(",") : ""}\n${rows.map(row => Object.values(row).map(csvCell).join(",")).join("\n")}\n`;
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
const quantile = (xs, p) => { if (!xs.length) return null; const ys = [...xs].sort((a, b) => a - b); return ys[Math.ceil(p * ys.length) - 1]; };
const sha256 = text => createHash("sha256").update(text).digest("hex");
const svgLine = ({title, width = 900, height = 420, series, maxY, yLabel, xLabel = "Target offset (frames)", xTicks = []}) => {
  const left = 72, top = 54, right = 30, bottom = 58, plotW = width - left - right, plotH = height - top - bottom;
  const colors = ["#2563eb", "#dc2626", "#16a34a", "#9333ea", "#ea580c", "#0891b2"];
  const xMax = Math.max(...series.flatMap(s => s.points.map(p => p.x)));
  const yMax = maxY ?? Math.max(1, ...series.flatMap(s => s.points.map(p => p.y ?? 0)));
  const X = x => left + x / xMax * plotW, Y = y => top + plotH - y / yMax * plotH;
  const grid = Array.from({length: 5}, (_, i) => { const y = top + plotH * i / 4, v = yMax * (4 - i) / 4;
    return `<line x1="${left}" y1="${y}" x2="${left + plotW}" y2="${y}" stroke="#d1d5db"/><text x="${left - 10}" y="${y + 4}" text-anchor="end" font-size="12">${v.toFixed(2)}</text>`; }).join("");
  const paths = series.map((s, i) => `<polyline fill="none" stroke="${colors[i % colors.length]}" stroke-width="2.5" points="${s.points.map(p => `${X(p.x)},${Y(p.y ?? 0)}`).join(" ")}"/>` +
    s.points.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y ?? 0)}" r="3.5" fill="${colors[i % colors.length]}"/>`).join("")).join("");
  const legend = series.map((s, i) => `<text x="${left + i * 170}" y="${height - 14}" font-size="12" fill="${colors[i % colors.length]}">${s.name}</text>`).join("");
  const ticks = xTicks.map(({x, label}) => `<line x1="${X(x)}" y1="${top + plotH}" x2="${X(x)}" y2="${top + plotH + 5}" stroke="#111827"/><text x="${X(x)}" y="${top + plotH + 18}" text-anchor="middle" font-size="10">${label}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/><text x="${width / 2}" y="28" text-anchor="middle" font-size="18">${title}</text>${grid}<line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#111827"/><line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#111827"/><text transform="translate(18 ${top + plotH / 2}) rotate(-90)" text-anchor="middle" font-size="13">${yLabel}</text><text x="${left + plotW / 2}" y="${height - 36}" text-anchor="middle" font-size="13">${xLabel}</text>${ticks}${paths}${legend}</svg>`;
};

async function main() {
  const [inputArg, outputArg, syntheticArg] = process.argv.slice(2);
  if (!inputArg || !outputArg || !syntheticArg) throw new Error("Usage: node analyze-q2-failures.mjs <authorized-P2-r01-root> <private-output-dir> <synthetic-120-full.json>");
  const inputRoot = resolve(inputArg), outputRoot = resolve(outputArg), syntheticPath = resolve(syntheticArg);
  if (relative(repoRoot, outputRoot) === "" || !relative(repoRoot, outputRoot).startsWith(`..${sep}`) || !isAbsolute(outputRoot)) {
    throw new Error("Q2 report output must be outside the repository");
  }
  if (outputRoot.startsWith(inputRoot + sep) || inputRoot.startsWith(outputRoot + sep)) throw new Error("Report output and immutable input must be separate");
  const synthetic = JSON.parse(await readFile(syntheticPath, "utf8"));
  if (synthetic.evidence?.startsWith("synthetic-only") !== true || synthetic.protocol?.frames !== 120 || synthetic.protocol?.tracked_steps !== 119) {
    throw new Error("Expected the labeled synthetic 120-frame full report");
  }
  const eventRows = [], survivalRows = [], carryRows = [], regionRows = [], stageRows = [], eigenRows = [];
  const lossTrajectory = new Map(), p2Stage = new Map();
  for (const sequence of sequences) for (const variant of variants) for (const repeat of repeats) {
    const base = `${sequence}/${variant}/${repeat}`;
    const diagnostics = JSON.parse(await readFile(`${inputRoot}/${sequence}/${variant}/${repeat}/diagnostics_${sequence}_P2_${variant}.json`, "utf8")).rows;
    const predictions = JSON.parse(await readFile(`${inputRoot}/${sequence}/${variant}/${repeat}/pred_${sequence}_P2_${variant}.json`, "utf8"));
    const stages = JSON.parse(await readFile(`${inputRoot}/${sequence}/${variant}/${repeat}/stages_${sequence}_P2_${variant}.json`, "utf8")).rows;
    if (predictions.length !== 119 || diagnostics.length !== 119 * 50) throw new Error(`${base}: expected full 119-step P2 diagnostics`);
    const firstLosses = diagnostics.filter(row => row.firstLossOriginalFrame !== null);
    for (const row of firstLosses) {
      const region = regions.find(([from, to]) => row.semanticId >= from && row.semanticId <= to)?.[2] ?? "unknown";
      const targetOffset = row.firstLossOriginalFrame - predictions[0].original_frame + 1;
      eventRows.push({sequence, variant, repeat, semantic_id: row.semanticId, facial_region: region,
        original_frame: row.firstLossOriginalFrame, target_offset: targetOffset, failure_stage: row.failureStage,
        raw_reason: row.rawReason, shared_reason: row.sharedReason, failed_level: row.failedLevel,
        failure_min_eigenvalue: row.failureMinEigenvalue, forward_iterations: row.forwardIterationsByLevel,
        backward_iterations: row.backwardIterationsByLevel, final_displacement: row.finalDisplacement,
        first_loss_event_count: 1});
      eigenRows.push({sequence, variant, repeat, semantic_id: row.semanticId, original_frame: row.firstLossOriginalFrame,
        raw_reason: row.rawReason, failure_stage: row.failureStage, failed_level: row.failedLevel,
        failure_min_eigenvalue: row.failureMinEigenvalue, forward_iterations_by_level: row.forwardIterationsByLevel,
        backward_iterations_by_level: row.backwardIterationsByLevel, failure_update_step_magnitude: row.failureUpdateStepMagnitude});
      const timeKey = `${sequence}/${variant}`;
      const frame = row.firstLossOriginalFrame;
      lossTrajectory.set(`${timeKey}/${frame}`, (lossTrajectory.get(`${timeKey}/${frame}`) ?? 0) + 1);
    }
    carryRows.push({sequence, variant, repeat, first_loss_events: firstLosses.length,
      carried_loss_slots: diagnostics.filter(row => row.carriedLoss).length,
      lost_target_slots: predictions.reduce((sum, frame) => sum + frame.points.filter(point => point.state === "lost").length, 0),
      target_slots: 119 * 50});
    for (const [from, to, region] of regions) {
      const ids = new Set(Array.from({length: to - from + 1}, (_, i) => from + i));
      const total = predictions.length * ids.size;
      const proposed = predictions.reduce((sum, frame) => sum + frame.points.filter(point => ids.has(point.semantic_id) && point.state === "proposed").length, 0);
      const lost = total - proposed;
      regionRows.push({sequence, variant, repeat, facial_region: region, semantic_ids: `${from}-${to}`,
        target_slots: total, proposed_slots: proposed, lost_slots: lost, proposal_coverage: proposed / total,
        first_loss_events: firstLosses.filter(row => ids.has(row.semanticId)).length,
        interpretation: "proposal coverage only; no gold/NME"});
    }
    for (const [index, row] of stages.entries()) {
      for (const [stage, ms] of Object.entries(row.stagesMs)) {
        const key = `${sequence}/${variant}/${stage}`;
        if (!p2Stage.has(key)) p2Stage.set(key, []);
        p2Stage.get(key).push(ms);
      }
      stageRows.push({sequence, variant, repeat, target_offset: index + 1, original_frame: predictions[index].original_frame,
        tracker_ms: row.trackerMs, ...Object.fromEntries(Object.entries(row.stagesMs).map(([key, value]) => [`${key}_ms`, value])),
        unattributed_ms: row.unattributedMs, scheduler_yield_count: row.schedulerYieldCount, scheduler_wait_ms: row.schedulerWaitMs});
    }
    for (const semanticId of [3, 6, 7]) {
      const valid = predictions.filter(frame => frame.points[semanticId].state === "proposed");
      const first = firstLosses.find(row => row.semanticId === semanticId);
      survivalRows.push({sequence, variant, repeat, semantic_id: semanticId,
        facial_region: regions.find(([a, b]) => semanticId >= a && semanticId <= b)?.[2],
        proposed_frames: valid.length, first_loss_original_frame: first?.firstLossOriginalFrame ?? null,
        first_loss_offset: first ? first.firstLossOriginalFrame - predictions[0].original_frame + 1 : null,
        last_valid_original_frame: valid.at(-1)?.original_frame ?? null, survives_last_frame: valid.length === 119});
    }
  }
  const stageSummary = [...p2Stage].map(([key, values]) => { const [sequence, variant, stage] = key.split("/"); return {
    sequence, variant, stage, samples: values.length, mean_ms: mean(values), median_ms: quantile(values, 0.5), p95_ms: quantile(values, 0.95),
  }; });
  const targetOffsets = new Set(offsets);
  const syntheticRows = [];
  const methods = synthetic.methods.filter(method => ["M0", "M1", "M2"].includes(method.name));
  for (const frameOffset of offsets) {
    const fixture = makeValidationPair({name: `q2-120-offset-${frameOffset}`, group: "synthetic-translation", width: 256, height: 192,
      texture: "face-proxy", points: "face-proxy", transform: {dx: frameOffset * 0.2, dy: frameOffset * 0.1}}, 46046);
    for (const method of methods) {
      const prediction = method.predictions.find(row => row.frame_key.frameIndex === frameOffset);
      if (!prediction) throw new Error(`${method.name}: missing synthetic frame ${frameOffset}`);
      const truth = new Map(fixture.expected.map(point => [point.semanticId, point.position]));
      const eligible = new Set(fixture.eligible);
      const errors = [], eligibleProposed = [], eligibleTotal = eligible.size;
      let proposedEligible = 0, lostEligible = 0;
      for (const point of prediction.points) {
        if (!eligible.has(point.semantic_id)) continue;
        if (!point.state || point.x === null || point.y === null) { lostEligible++; continue; }
        proposedEligible++;
        const target = truth.get(point.semantic_id);
        if (target) { const error = Math.hypot(point.x - target.x, point.y - target.y); errors.push(error); eligibleProposed.push(error); }
      }
      syntheticRows.push({evidence_class: "synthetic-only", fixture_id: "vf046-steptracker-synthetic-120", seed: 46046,
        method: method.name, target_offset: frameOffset, eligible: eligibleTotal, proposed_eligible: proposedEligible,
        lost_eligible: lostEligible, coverage: eligibleTotal ? proposedEligible / eligibleTotal : null,
        mean_pixel_error: mean(errors), median_pixel_error: quantile(errors, 0.5), p95_pixel_error: quantile(errors, 0.95),
        threshold: "5 px correctness available in full report; this row summarizes pixel error on proposed eligible points"});
    }
  }
  const trajectorySeries = sequences.flatMap(sequence => variants.map(variant => {
    const keys = [...lossTrajectory.keys()].filter(key => key.startsWith(`${sequence}/${variant}/`));
    const points = [...new Set(keys.map(key => Number(key.split("/").at(-1))))].sort((a, b) => a - b)
      .map(frame => ({x: frame - (sequence === "S01" ? 3900 : 690), y: lossTrajectory.get(`${sequence}/${variant}/${frame}`) ?? 0}));
    return {name: `${sequence}-${variant}`, points};
  }));
  const regionAgg = regions.map(([from, to, name], index) => {
    const rows = regionRows.filter(row => row.facial_region === name);
    return {name, x: index + 1, y: mean(rows.map(row => row.proposal_coverage))};
  });
  const stageSeries = sequences.flatMap(sequence => variants.slice(0, 2).map(variant => ({name: `${sequence}-${variant}`,
    points: stageSummary.filter(row => row.sequence === sequence && row.variant === variant).map(row => ({x: orderedStages.indexOf(row.stage) + 1, y: row.mean_ms}))})));
  const errorSeries = ["M0", "M1", "M2"].map(name => ({name, points: syntheticRows.filter(row => row.method === name).map(row => ({x: row.target_offset, y: row.mean_pixel_error}))}));
  const lossCsvRows = [...lossTrajectory].map(([key, count]) => { const [sequence, variant, frame] = key.split("/"); return {sequence, variant, original_frame: Number(frame), target_offset: Number(frame) - (sequence === "S01" ? 3900 : 690), first_loss_events: count}; });
  const report = `# Tracking failure analysis — Q2\n\nEvidence classes are separated. P2 tables are descriptive diagnostics from authorized-local-dmd tracking artifacts; they are not ground-truth accuracy. Synthetic tables use the independently generated 120-frame fixture and scorer-only target geometry, never supplied to the tracker.\n\n## DMD observations\n\n- The actual VF50-BP1 taxonomy maps ID 3 to the driver's left eyebrow (0–4), ID 6 to the driver's right eyebrow (5–9), and ID 7 to the driver's right eyebrow.\n- Across the 24 P2 freezes, ID 7 is lost in every run; ID 3 is lost only in S02; ID 6 survives all runs. S01 first loses ID 7 at original frame 3901. In S02, FB-off variants first lose ID 7/3 at original frames 708/778; FB-on variants first lose them at 707/777.\n- Recorded raw reason is low-texture-or-singular-gradient. This supports a solver conditioning/threshold observation. It does not establish blur, occlusion, lighting, or head pose as the visual cause; no image-based cause is claimed here.\n- Each first loss is followed by carried loss across later target steps. The event counts and carried slots are separate in the CSVs.\n- The FB-on S02 runs report the earlier failure at the backward LK stage; FB-off runs report forward LK. This is a diagnostic difference, not evidence that either prediction is more accurate.\n- At P2-r01's two sequences, sequence and method rows share the same source/session; they are descriptive dev evidence, not independent held-out validation.\n\n## Synthetic 120-frame reproduction\n\nThe fixture is a VF50-BP1 face proxy with known gradual translation, seed 46046, 120 frames and 119 steps. The full result records generator/input hashes and does not expose target truth to the tracker. Pixel error is measured only after tracking for proposed eligible points. M1/M2 pyramid reuse parity is reported in the source run; it is not a new method candidate. Synthetic evidence does not predict DMD NME.\n\n## Prioritized Q3 hypotheses\n\n1. Eyebrow points with near-threshold minimum eigenvalues are vulnerable to early LK failure; compare a preregistered patch-conditioning candidate on separate synthetic dev seeds.\n2. FB may move the recorded failure one frame earlier for weak-gradient points; quantify the coverage-versus-error tradeoff on synthetic held-out seeds before considering promotion.\n3. A fixed adjacent-frame reference may accumulate error or lose support under long gradual motion; compare reference strategies as a separate offline prototype, without changing the shared tracking contract.\n\nSee adjacent CSV/SVG artifacts for first-loss events, carry, region coverage, stage timing, eigenvalue/convergence details, landmark survival, and synthetic offset errors. No DMD images or gold were used.\n`;
  await mkdir(outputRoot, {recursive: true});
  const artifacts = {
    "TRACKING_FAILURE_ANALYSIS.md": report,
    "first_loss_events.csv": csv(eventRows), "carried_loss_summary.csv": csv(carryRows),
    "facial_region_summary.csv": csv(regionRows), "stage_failure_summary.csv": csv(stageSummary),
    "stage_profile_by_step.csv": csv(stageRows), "eigenvalue_convergence_analysis.csv": csv(eigenRows),
    "temporal_drift_synthetic.csv": csv(syntheticRows), "landmark_survival.csv": csv(survivalRows),
    "loss_by_time.csv": csv(lossCsvRows),
    "loss_by_time.svg": svgLine({title: "P2 first-loss events by target offset", series: trajectorySeries, yLabel: "First-loss events across 3 repeats"}),
    "synthetic_error_by_offset.svg": svgLine({title: "Synthetic 120-frame pixel error by temporal offset", series: errorSeries, yLabel: "Mean pixel error on proposed eligible points"}),
    "proposal_coverage_by_region.svg": svgLine({title: "P2 proposal coverage by VF50 facial region", series: [{name: "mean coverage", points: regionAgg.map(row => ({x: row.x, y: row.y}))}], maxY: 1, yLabel: "Proposal coverage (not accuracy)", xLabel: "VF50 facial region", xTicks: regionAgg.map(row => ({x: row.x, label: row.name}))}),
    "runtime_by_stage.svg": svgLine({title: "P2 mean runtime by stage", series: stageSeries, yLabel: "Mean milliseconds per transition", xLabel: "Tracker stage (ordered)", xTicks: orderedStages.map((stage, index) => ({x: index + 1, label: stage}))}),
  };
  for (const [name, contents] of Object.entries(artifacts)) await writeFile(resolve(outputRoot, name), contents, {flag: "wx"});
  const checksum = Object.entries(artifacts).map(([name, contents]) => `${sha256(contents)}  ${name}`).sort().join("\n") + "\n";
  await writeFile(resolve(outputRoot, "checksums.sha256"), checksum, {flag: "wx"});
  console.log(JSON.stringify({status: "complete", output: outputRoot, artifacts: Object.keys(artifacts).length + 1,
    p2_runs: sequences.length * variants.length * repeats.length, first_loss_events: eventRows.length,
    synthetic_offsets: [...targetOffsets], synthetic_method_rows: syntheticRows.length,
    evidence: "DMD diagnostics descriptive only; synthetic error is synthetic-only"}));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await main(); } catch (error) { console.error(JSON.stringify({status: "failed", error: error.message})); process.exitCode = 1; }
}
