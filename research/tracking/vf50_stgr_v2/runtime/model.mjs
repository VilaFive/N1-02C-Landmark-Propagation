// Versioned dependency-free candidate validation. No network or implicit assets.
export const METHODS=['G1','G2','G3','G4','G5','TEMPORAL','REFERENCE','GLOBAL'];
export const FEATURES=['residual','condition','support','uncertainty','age','ncc','margin','texture','reciprocal','local_consistency',...METHODS];
const dense=(s,name,x)=>s[name+'.weight'].map((row,i)=>row.reduce((a,v,j)=>a+v*x[j],s[name+'.bias'][i]));
export function validateAsset(asset,configHash){
  if(!asset || asset.schema!=='vf50-stgr-v2-candidate-net-json' || asset.version!=='2.0.0-research' ||
    asset.config_hash!==configHash || JSON.stringify(asset.features)!==JSON.stringify(FEATURES) ||
    ![16,24].includes(asset.hidden) || !/^[a-f0-9]{64}$/.test(asset.checkpoint_sha256))throw Error('Incompatible or missing model');
  const shapes={'encoder.0':[asset.hidden,18],'encoder.2':[asset.hidden,asset.hidden],validation:[1,asset.hidden],
    residual:[2,asset.hidden],uncertainty:[1,asset.hidden],visibility:[3,asset.hidden]};
  for(const [key,[rows,cols]] of Object.entries(shapes)){
    const w=asset.state?.[key+'.weight'],b=asset.state?.[key+'.bias'];
    if(!Array.isArray(w)||w.length!==rows||w.some(r=>!Array.isArray(r)||r.length!==cols||r.some(v=>!Number.isFinite(v)))||
      !Array.isArray(b)||b.length!==rows||b.some(v=>!Number.isFinite(v)))throw Error('Malformed weights');
  }
  return asset;
}
export async function verifiedAsset(raw,expectedSha256,configHash){
  if(!/^[a-f0-9]{64}$/.test(expectedSha256))throw Error('Missing trusted asset checksum');
  const bytes=new TextEncoder().encode(raw);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
  if(hash!==expectedSha256)throw Error('Asset checksum mismatch');
  return validateAsset(JSON.parse(raw),configHash);
}
export function runModel(asset,x){
  if(x.length!==18 || x.some(v=>!Number.isFinite(v)))throw Error('Invalid features');
  const s=asset.state,h=dense(s,'encoder.0',x).map(v=>Math.max(0,v));
  const z=dense(s,'encoder.2',h).map(v=>Math.max(0,v));
  const raw=dense(s,'uncertainty',z)[0];
  return {score:1/(1+Math.exp(-dense(s,'validation',z)[0])),residual:dense(s,'residual',z).map(v=>3*Math.tanh(v)),
    sigma:Math.max(raw,0)+Math.log1p(Math.exp(-Math.abs(raw)))+.1,visibility:dense(s,'visibility',z)};
}
export function features(c,frame){
  const e=c.evidence??{};
  return [c.residual/5,Math.min(c.condition,1e5)/1e5,c.support.length/50,c.uncertainty/10,(frame-c.referenceFrame)/120,
    e.ncc??0,e.margin??0,e.texture??0,(e.reciprocal_error??10)/10,(c.local_consistency??10)/10,...METHODS.map(m=>+(m===c.method))];
}
