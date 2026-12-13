// Dependency-free CPU inference for the versioned VF50-STGR export. No fetch/network in the predictor.
const sigmoid=x=>1/(1+Math.exp(-x));
const relu=x=>Math.max(0,x);
const zeros=n=>Array(n).fill(0);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const cat=(a,b)=>a.concat(b);

function dot(row,x,bias=0){
  let sum=bias;
  for(let j=0;j<x.length;j++)sum+=row[j]*x[j];
  return sum;
}

function linear(s,name,x){
  const w=s[`${name}.weight`],b=s[`${name}.bias`];
  if(!w || w[0].length!==x.length)throw Error(`Invalid linear weights: ${name}`);
  const result=Array(w.length);
  for(let i=0;i<w.length;i++)result[i]=dot(w[i],x,b?.[i]??0);
  return result;
}

export function validateAsset(asset){
  if(!asset || asset.schema!=='vf50-stgr-json-fp32-v1' || asset.input_channels!==74 ||
    !['none','gnn','gat'].includes(asset.config?.spatial) || !['none','gru','tcn','transformer'].includes(asset.config?.temporal) ||
    !Number.isInteger(asset.config?.hidden) || asset.config.hidden<4 || asset.config.hidden>64 ||
    !asset.state || !Object.values(asset.state).flat(Infinity).every(Number.isFinite))throw Error('Invalid or unavailable model weights');
  return asset;
}

function graph(s,name,h,reliability,attention){
  const messages=h.map(row=>linear(s,`${name}.message`,row).map(Math.tanh));
  const qs=attention?h.map(row=>linear(s,`${name}.query`,row)):null;
  const ks=attention?h.map(row=>linear(s,`${name}.key`,row)):null;
  return h.map((row,i)=>{
    const weights=h.map((_,j)=>{
      const v=s[`${name}.adjacency`][i][j]*reliability[j];
      if(!attention || v===0)return v;
      const score=qs[i].reduce((sum,q,k)=>{const z=q+ks[j][k];return sum+(z>=0?z:.2*z);},0)/qs[i].length;
      // Bounded hidden dimensions; a common softmax shift cancels in the normalization.
      return v*Math.exp(Math.max(-50,Math.min(50,score)));
    });
    const denominator=Math.max(weights.reduce((a,b)=>a+b,0),1e-8);
    const message=zeros(row.length);
    weights.forEach((v,j)=>{if(v)for(let k=0;k<row.length;k++)message[k]+=v/denominator*messages[j][k];});
    return linear(s,`${name}.update`,cat(row,message)).map(relu);
  });
}

function gru(s,h,mask,c){
  const state=Array.from({length:50},()=>zeros(c));
  return h.map((frame,t)=>frame.map((x,i)=>{
    if(mask[t]){
      const wi=s['temporal.cell.weight_ih'],wh=s['temporal.cell.weight_hh'];
      const bi=s['temporal.cell.bias_ih'],bh=s['temporal.cell.bias_hh'];
      const input=wi.map((r,j)=>dot(r,x,bi[j]));
      const hidden=wh.map((r,j)=>dot(r,state[i],bh[j]));
      state[i]=state[i].map((old,j)=>{
        const r=sigmoid(input[j]+hidden[j]),z=sigmoid(input[c+j]+hidden[c+j]);
        const n=Math.tanh(input[2*c+j]+r*hidden[2*c+j]);
        return (1-z)*n+z*old;
      });
    }
    return mask[t]?state[i].slice():zeros(c);
  }));
}

function convolution(s,name,sequence,dilation){
  const weights=s[`${name}.weight`],bias=s[`${name}.bias`],c=bias.length;
  return sequence.map((frame,t)=>frame.map((_,node)=>weights.map((row,out)=>{
    let value=bias[out];
    for(let input=0;input<c;input++)for(let k=0;k<3;k++){
      const index=t-(2-k)*dilation;
      if(index>=0)value+=row[input][k]*sequence[index][node][input];
    }
    return relu(value);
  })));
}

function transformer(s,h,mask,c){
  let position=-1;
  const z=h.map((frame,t)=>{
    if(mask[t])position++;
    const p=Math.max(position,0);
    return frame.map(row=>row.map((v,j)=>v+(j%2===0?Math.sin(p*Math.exp(-Math.log(10000)*(j-j%2)/c)):Math.cos(p*Math.exp(-Math.log(10000)*(j-j%2)/c)))));
  });
  const qkv=z.map(frame=>frame.map(row=>linear(s,'temporal.qkv',row)));
  return z.map((frame,t)=>frame.map((row,node)=>{
    const joined=zeros(c),half=c/2;
    for(let head=0;head<2;head++){
      const scores=[];
      for(let k=0;k<=t;k++){
        let score=0;
        for(let j=0;j<half;j++)score+=qkv[t][node][head*half+j]*qkv[k][node][c+head*half+j];
        scores.push(mask[k]?score/Math.sqrt(half):-1e4);
      }
      const max=Math.max(...scores),weights=scores.map((v,k)=>mask[k]?Math.exp(v-max):0);
      const sum=Math.max(weights.reduce((a,b)=>a+b,0),1e-8);
      for(let k=0;k<=t;k++)for(let j=0;j<half;j++)joined[head*half+j]+=weights[k]/sum*qkv[k][node][2*c+head*half+j];
    }
    const a=add(row,linear(s,'temporal.proj',joined));
    const result=add(a,linear(s,'temporal.ff2',linear(s,'temporal.ff1',a).map(relu)));
    return mask[t]?result:zeros(c);
  }));
}

export function runModel(asset,features,{signal=null,timeMask=null}={}){
  validateAsset(asset);
  const t=features.length,c=asset.config.hidden,s=asset.state;
  if(!Number.isInteger(t) || t<1 || t>32 || features.some(f=>f.length!==50 || f.some(p=>p.length!==74 || !p.every(Number.isFinite))))throw Error('Invalid feature tensor');
  const mask=timeMask??Array(t).fill(true);
  if(mask.length!==t || mask.some(v=>typeof v!=='boolean'))throw Error('Invalid temporal mask');
  const cancelled=()=>{if(signal?.aborted)throw Error('cancelled');};
  cancelled();
  if(['no_image','no_motion'].includes(asset.input_ablation)){
    const indexes=asset.input_ablation==='no_image'?[13,14,15,19,28,29,30,31,27]:[4,5,6,7,8,9,21,36];
    features=features.map(frame=>frame.map(row=>row.map((v,j)=>indexes.includes(j)||indexes.includes(j-37)?0:v)));
  }
  let h=features.map(frame=>frame.map((row,id)=>linear(s,'input',cat(row,s['semantic.weight'][id])).map(relu)));
  if(asset.config.spatial!=='none')h=h.map((frame,i)=>{
    cancelled();const reliability=features[i].map(row=>row[10]*row[35]);
    let result=graph(s,'graph',frame,reliability,asset.config.spatial==='gat');
    if(asset.config.depth===2)result=graph(s,'graph2',result,reliability,asset.config.spatial==='gat');
    return result;
  });
  const masked=h.map((frame,i)=>frame.map(row=>mask[i]?row:zeros(c)));
  let temporal=masked;
  if(asset.config.temporal==='gru')temporal=gru(s,masked,mask,c);
  if(asset.config.temporal==='tcn'){
    const a=convolution(s,'temporal.conv1',masked,1).map((frame,i)=>frame.map(row=>mask[i]?row:zeros(c)));
    const b=convolution(s,'temporal.conv2',a,2);
    temporal=masked.map((frame,i)=>frame.map((row,j)=>mask[i]?add(row,b[i][j]):zeros(c)));
  }
  if(asset.config.temporal==='transformer')temporal=transformer(s,masked,mask,c);
  const result={residual:[],visibility:[],log_variance:[],rejection:[]};
  h.forEach((frame,i)=>{
    cancelled();const outputs=frame.map((row,j)=>{
      const z=linear(s,'fusion',cat(row,temporal[i][j])).map(relu);
      return {residual:linear(s,'residual',z).map(v=>Math.tanh(v)*asset.config.residual_limit),
        visibility:linear(s,'visibility',z),log_variance:linear(s,'log_variance',z).map(v=>Math.max(-9,Math.min(2,v))),
        rejection:linear(s,'rejection',z)};
    });
    for(const key of Object.keys(result))result[key].push(outputs.map(o=>o[key]));
  });
  return result;
}

export function summarizeLast(output,scale){
  const t=output.residual.length-1;
  return output.residual[t].map((residual,id)=>{
    const logits=output.rejection[t][id],max=Math.max(...logits),weights=logits.map(v=>Math.exp(v-max));
    return {semanticId:id,residual:{x:residual[0],y:residual[1]},acceptScore:weights[0]/weights.reduce((a,b)=>a+b,0),
      sigmaPx:Math.sqrt(output.log_variance[t][id].map(Math.exp).reduce((a,b)=>a+b,0)/2)*scale};
  });
}
