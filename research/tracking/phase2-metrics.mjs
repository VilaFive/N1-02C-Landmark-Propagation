export function summarizeCandidate(rows,name){
  const eligible=rows.filter(r=>r.eligible),negative=rows.filter(r=>!r.eligible),accepted=rows.filter(r=>r.candidates[name].status==="RECOVERY_PROPOSAL");
  const correct=accepted.filter(r=>r.eligible&&r.candidates[name].errorPx<=5),wrongLocation=accepted.filter(r=>r.eligible&&r.candidates[name].errorPx>5),negativeAccepted=accepted.filter(r=>!r.eligible),errors=accepted.filter(r=>r.eligible).map(r=>r.candidates[name].errorPx);
  const pck=t=>eligible.length?eligible.filter(r=>r.candidates[name].status==="RECOVERY_PROPOSAL"&&r.candidates[name].errorPx<=t).length/eligible.length:null;
  const ranked=[...accepted].sort((a,b)=>(a.candidates[name].features.uncertaintyPx??a.candidates[name].features.geometryResidualPx??Infinity)-(b.candidates[name].features.uncertaintyPx??b.candidates[name].features.geometryResidualPx??Infinity));
  const curve=[];for(const fraction of [.25,.5,.75,1]){const subset=ranked.slice(0,Math.max(1,Math.ceil(ranked.length*fraction))),good=subset.filter(r=>r.eligible&&r.candidates[name].errorPx<=5).length;curve.push({heuristicCut:fraction,accepted:subset.length,correct:good,precision:subset.length?good/subset.length:null,recall:eligible.length?good/eligible.length:null,coverage:eligible.length?subset.filter(r=>r.eligible).length/eligible.length:null,risk:subset.length?1-good/subset.length:null});}
  const sorted=[...errors].sort((a,b)=>a-b);
  return {cases:rows.length,eligible:eligible.length,ineligible:negative.length,accepted:accepted.length,correctRecoveries:correct.length,
    falseRecoveries:wrongLocation.length+negativeAccepted.length,falseRecoveryWrongLocation:wrongLocation.length,falseAcceptNegative:negativeAccepted.length,
    confusionMatrix:{positive:{truePositive:correct.length,falseNegative:eligible.length-correct.length},negative:{falsePositive:negativeAccepted.length,trueNegative:negative.length-negativeAccepted.length},wrongLocationWithinEligible:wrongLocation.length,
      denominators:{eligible:eligible.length,negative:negative.length,allCases:rows.length,accepted:accepted.length}},
    precision:accepted.length?correct.length/accepted.length:null,recall:eligible.length?correct.length/eligible.length:null,
    coverage:eligible.length?accepted.filter(r=>r.eligible).length/eligible.length:null,
    abstentionEligible:eligible.length?rows.filter(r=>r.eligible&&r.candidates[name].status==="ABSTAIN").length/eligible.length:null,
    falseRecoveryRateIneligible:negative.length?accepted.filter(r=>!r.eligible).length/negative.length:null,pck2:pck(2),pck5:pck(5),
    meanErrorAccepted:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,p95ErrorAccepted:sorted.length?sorted[Math.ceil(.95*sorted.length)-1]:null,
    riskCoverageCurve:curve,precisionRecallCurve:curve.map(({precision,recall,coverage,risk})=>({precision,recall,coverage,risk})),
    curveScore:"heuristic ranking only; not calibrated confidence",nme:"N/A (synthetic geometry has no approved face-size normalizer)"};
}
