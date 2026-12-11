import {createHash} from "node:crypto";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
import {summarizeCandidate} from "./phase2-metrics.mjs";

const sourcePath = "research/tracking/phase2-synthetic-results-20261211.json";
const outputPath = "research/tracking/phase2-confusion-matrix-audit-20261211.json";
const sourceBytes = readFileSync(sourcePath);
const source = JSON.parse(sourceBytes.toString("utf8"));
const methods = ["G3", "P2-GLOBAL-R1", "P2-LOCAL-R1", "P2-GLOBAL-LOCAL-R1", "P2-GRAPH-R1"];
const result = {
  schema: "vf046-phase2-confusion-audit-v1",
  protocol: source.protocol,
  audit: "Post-hoc metric classification over frozen synthetic case rows; no candidate execution, tuning, or holdout selection.",
  source: {path: sourcePath, sha256: createHash("sha256").update(sourceBytes).digest("hex")},
  correctnessRule: "Eligible proposal is a true positive iff Euclidean error <= 5 px; eligible proposal > 5 px is wrong-location false recovery; any proposal on an ineligible negative is a negative-case false accept; abstentions on eligible/negative cases are FN/TN.",
  splits: {},
};
for (const split of ["dev", "holdout"]) {
  const rows = source.cases[split];
  const negativeEventCounts = {};
  for (const row of rows.filter(item => !item.eligible)) {
    for (const event of row.events) negativeEventCounts[event] = (negativeEventCounts[event] ?? 0) + 1;
  }
  result.splits[split] = {
    cases: rows.length,
    negativeCaseEvents: negativeEventCounts,
    methods: Object.fromEntries(methods.map(name => {
      const summary = summarizeCandidate(rows, name);
      return [name, {
        confusionMatrix: summary.confusionMatrix,
        falseRecoveriesTotal: summary.falseRecoveries,
        falseRecoveryWrongLocation: summary.falseRecoveryWrongLocation,
        falseAcceptNegative: summary.falseAcceptNegative,
        falseAcceptNegativeRate: summary.falseRecoveryRateIneligible,
        precision: summary.precision,
        recall: summary.recall,
        coverage: summary.coverage,
        abstentionEligible: summary.abstentionEligible,
        abstentionNegative: rows.filter(row => !row.eligible && row.candidates[name].status !== "RECOVERY_PROPOSAL").length,
      }];
    })),
  };
}
const serialized = `${JSON.stringify(result, null, 2)}\n`;
if (existsSync(outputPath)) {
  if (readFileSync(outputPath, "utf8") !== serialized) throw new Error(`Existing audit differs from recomputed frozen rows: ${outputPath}`);
  console.log(JSON.stringify({outputPath, status: "EXISTING_AUDIT_MATCHES_FROZEN_INPUT", sourceSha256: result.source.sha256}, null, 2));
} else {
  writeFileSync(outputPath, serialized, {flag: "wx"});
  console.log(JSON.stringify({outputPath, status: "CREATED", sourceSha256: result.source.sha256}, null, 2));
}
