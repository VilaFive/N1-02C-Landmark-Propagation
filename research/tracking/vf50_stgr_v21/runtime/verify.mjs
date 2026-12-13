import {readFile,writeFile} from 'node:fs/promises';
import {runModel,validateAsset} from '../../vf50_stgr/runtime/model.mjs';
const [assetPath,inputPath,outputPath]=process.argv.slice(2),asset=JSON.parse(await readFile(assetPath,'utf8')),input=JSON.parse(await readFile(inputPath,'utf8'));
validateAsset(asset);const actual=runModel(asset,input.features);let error=0;
for(const key of Object.keys(actual)){
 const a=actual[key].flat(Infinity),b=input.expected[key].flat(Infinity);if(a.length!==b.length)throw Error('Shape mismatch');
 for(let i=0;i<a.length;i++)error=Math.max(error,Math.abs(a[i]-b[i]));
}
if(error>2e-5)throw Error(`Neural parity ${error}`);
const result={architecture:asset.v21.trial,parameters:asset.parameters,max_abs_error:error,pass:true};
await writeFile(outputPath,JSON.stringify(result,null,2),{flag:'wx'});console.log(result);
