/** Build an ignored localhost-only MV3 verification package without editing shared manifest/build. */
import {readFile,mkdir,copyFile,writeFile,readdir} from 'node:fs/promises';
import path from 'node:path';
const target=path.resolve('.local/vf043-extension');
await mkdir(path.join(target,'runtime'),{recursive:true});
for(const file of await readdir('dist/extension/src/adapter')) if(file.endsWith('.js'))
  await copyFile(path.join('dist/extension/src/adapter',file),path.join(target,'runtime',file));
const jobs=JSON.parse(await readFile('data/build_phase/cvat_jobs.json','utf8'));
const permission={origin:'http://localhost:8080',version:'2.83.0',jobs:{}};
for(const [name,j] of Object.entries(jobs)) {
 if(name.endsWith('_gold'))continue;
 const sid=name.split('_')[0];
 const originalFrames={};
 if(name==='synthetic')for(let i=0;i<j.frames;i++)originalFrames[i]=i;
 else {
  const csv=(await readFile(`data/build_phase/${sid}/mapping.csv`,'utf8')).replace(/^\uFEFF/,'').trim().split(/\r?\n/).slice(1);
  for(const row of csv){const cols=row.split(',');originalFrames[Number(cols[1])]=Number(cols[2]);}
 }
 permission.jobs[j.job_id]={sequenceId:name==='synthetic'?'synthetic-vf043':sid,ungroupedDriverId:'confirmed-driver-1',originalFrames};
}
await writeFile(path.join(target,'entry.js'),`import {installCvatPlugin} from './runtime/cvat-plugin.js';\nif (!window.vilaFiveVF043) window.vilaFiveVF043=installCvatPlugin(window,${JSON.stringify(permission)});\n`);
await writeFile(path.join(target,'bootstrap.js'),`const s=document.createElement('script');s.type='module';s.src=chrome.runtime.getURL('entry.js');(document.head||document.documentElement).appendChild(s);s.onload=()=>s.remove();\n`);
await writeFile(path.join(target,'manifest.json'),JSON.stringify({manifest_version:3,name:'VilaFive VF-043 local verification',version:'0.1.0',content_scripts:[{matches:['http://localhost:8080/*'],js:['bootstrap.js'],run_at:'document_idle'}],web_accessible_resources:[{resources:['entry.js','runtime/*.js'],matches:['http://localhost:8080/*']}]},null,2));
console.log('Local read-only MV3 package:',target,'allowed jobs:',Object.keys(permission.jobs).join(', '));
