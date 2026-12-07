#!/usr/bin/env node
// Print the four deterministic P2 effective configs from the built tracker.
import {createStepTracker} from "../../dist/packages/qc-core/src/tracking/index.js";

const variants = [
  ["A00", false, false],
  ["A10", true, false],
  ["A01", false, true],
  ["A11", true, true],
];
const rows = [];
for (const [variant, forwardBackwardEnabled, ambiguityRejectionEnabled] of variants) {
  const tracker = await createStepTracker("m1", {forwardBackwardEnabled, ambiguityRejectionEnabled});
  if (tracker.effectiveConfig.experiment?.variant !== variant) {
    throw new Error(`Expected ${variant}; tracker resolved ${tracker.effectiveConfig.experiment?.variant}`);
  }
  rows.push({
    variant,
    algorithm: tracker.algorithm,
    config_hash: tracker.configHash,
    effective_config: tracker.effectiveConfig,
  });
}
const defaults = {};
for (const method of ["m1", "m2"]) {
  const tracker = await createStepTracker(method);
  defaults[method.toUpperCase()] = {
    algorithm: tracker.algorithm,
    config_hash: tracker.configHash,
    effective_config: tracker.effectiveConfig,
  };
}
const numericalConfigs = new Set(rows.map(row => JSON.stringify(row.effective_config.config)));
if (numericalConfigs.size !== 1) throw new Error("P2 variants changed numerical LK configuration");
const ablationBackbone = new Set(rows.map(row => JSON.stringify({
  pyramidFallbackEnabled: row.effective_config.ablation.pyramidFallbackEnabled,
  backwardInitializationEnabled: row.effective_config.ablation.backwardInitializationEnabled,
  coarsePatchNormalizationEnabled: row.effective_config.ablation.coarsePatchNormalizationEnabled,
  pyramidReuseEnabled: row.effective_config.pyramidReuseEnabled,
})));
if (ablationBackbone.size !== 1) throw new Error("P2 variants changed non-factorial tracking options");
if (new Set(rows.map(row => row.config_hash)).size !== 4) throw new Error("P2 config hashes are not unique");
process.stdout.write(`${JSON.stringify({schema: "vf046-p2-effective-config-v1", legacy_defaults: defaults, variants: rows}, null, 2)}\n`);
