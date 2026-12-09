export function patchEvidence(sourceRgba,targetRgba,width,height,sourcePoint,targetPoint,windowSize=21){
  const radius=Math.floor(windowSize/2),margin=radius+1;
  const fits=point=>Number.isFinite(point?.x)&&Number.isFinite(point?.y)&&point.x-margin>=0&&point.y-margin>=0&&
    point.x+margin<width&&point.y+margin<height;
  if(!(sourceRgba instanceof Uint8ClampedArray)||!(targetRgba instanceof Uint8ClampedArray)||
     sourceRgba.length!==width*height*4||targetRgba.length!==width*height*4||!fits(sourcePoint)||!fits(targetPoint))return null;
  const gray=(rgba,x,y)=>{const i=(y*width+x)*4;return (0.299*rgba[i]+0.587*rgba[i+1]+0.114*rgba[i+2])/255;};
  const source=[],target=[];let sourceMean=0,targetMean=0,gradientEnergy=0;
  for(let oy=-radius;oy<=radius;oy++)for(let ox=-radius;ox<=radius;ox++){
    const sx=Math.round(sourcePoint.x+ox),sy=Math.round(sourcePoint.y+oy),tx=Math.round(targetPoint.x+ox),ty=Math.round(targetPoint.y+oy);
    const sv=gray(sourceRgba,sx,sy),tv=gray(targetRgba,tx,ty);source.push(sv);target.push(tv);sourceMean+=sv;targetMean+=tv;
    const gx=(gray(sourceRgba,sx+1,sy)-gray(sourceRgba,sx-1,sy))/2;
    const gy=(gray(sourceRgba,sx,sy+1)-gray(sourceRgba,sx,sy-1))/2;
    gradientEnergy+=gx*gx+gy*gy;
  }
  const n=source.length;sourceMean/=n;targetMean/=n;
  let sourceVariance=0,targetVariance=0,covariance=0;
  for(let i=0;i<n;i++){const a=source[i]-sourceMean,b=target[i]-targetMean;sourceVariance+=a*a;targetVariance+=b*b;covariance+=a*b;}
  sourceVariance/=n;targetVariance/=n;
  if(!Number.isFinite(sourceVariance)||!Number.isFinite(targetVariance)||!Number.isFinite(gradientEnergy)||
     sourceVariance<0.0001||targetVariance<0.0001)return {eligible:false,reason:"low-or-invalid-variance",sourceVariance,targetVariance,gradientEnergy};
  const correlation=covariance/Math.sqrt(sourceVariance*targetVariance*n*n);
  if(!Number.isFinite(correlation)||correlation<0.5)return {eligible:false,reason:"appearance-correlation-low",sourceVariance,targetVariance,gradientEnergy,correlation};
  return {eligible:true,reason:"quality-pass",sourceVariance,targetVariance,gradientEnergy,correlation};
}

export function selectReferencePolicy(records,currentFrameIndex,currentPrediction,targetPixels,activeIds,{
  maxAge=8,maxCandidates=3,windowSize=21,
}={}){
  if(!Number.isInteger(currentFrameIndex)||!Number.isInteger(maxAge)||maxAge<1||!Number.isInteger(maxCandidates)||maxCandidates<1){
    throw new RangeError("Reference selection bounds must be positive integers");
  }
  const targetPoints=new Map(currentPrediction.faces.flatMap(face=>face.points.map(point=>[`${face.faceId}:${point.semanticId}`,point])));
  const scored=[];
  for(const record of records){
    const age=currentFrameIndex-record.frameIndex;
    if(age<1||age>maxAge)continue;
    const referencePoints=new Map(record.draft.faces.flatMap(face=>face.points.map(point=>[`${face.faceId}:${point.semanticId}`,point])));
    const evidenceById=new Map();
    for(const id of activeIds){
      const referencePoint=referencePoints.get(id),targetPoint=targetPoints.get(id);
      if(!referencePoint?.position||referencePoint.state==="lost"||!targetPoint?.position||targetPoint.state==="lost")continue;
      const evidence=patchEvidence(record.pixels.rgba,targetPixels.rgba,targetPixels.width,targetPixels.height,
        referencePoint.position,targetPoint.position,windowSize);
      if(!evidence?.eligible)continue;
      evidence.score=evidence.correlation+0.1*Math.log1p(evidence.gradientEnergy)-0.01*(age-1);
      evidenceById.set(id,evidence);
    }
    if(evidenceById.size)scored.push({record,age,evidenceById,meanScore:[...evidenceById.values()].reduce((sum,row)=>sum+row.score,0)/evidenceById.size});
  }
  scored.sort((a,b)=>b.meanScore-a.meanScore||b.record.frameIndex-a.record.frameIndex);
  const candidates=scored.slice(0,maxCandidates);
  const selectedById=new Map();
  for(const id of activeIds){
    const options=candidates.flatMap(candidate=>{
      const evidence=candidate.evidenceById.get(id);return evidence? [{candidate,evidence}]:[];
    }).sort((a,b)=>b.evidence.score-a.evidence.score||b.candidate.record.frameIndex-a.candidate.record.frameIndex);
    selectedById.set(id,options.length?{record:options[0].candidate.record,age:options[0].candidate.age,evidence:options[0].evidence}:null);
  }
  return {candidateFrameIndices:candidates.map(candidate=>candidate.record.frameIndex),selectedById,
    candidateScores:scored.map(candidate=>({frameIndex:candidate.record.frameIndex,age:candidate.age,meanScore:candidate.meanScore,
      eligibleIds:candidate.evidenceById.size}))};
}
