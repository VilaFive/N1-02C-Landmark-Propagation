/** Run only this checkout's tracked test roots; never discover sibling worktrees. */
import {readdir} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
const roots=["extension/tests","packages/qc-core/tests"];
async function collect(dir){
  const files=[];
  for(const ent of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,ent.name);
    if(ent.isDirectory())files.push(...await collect(path));
    else if(ent.isFile()&&ent.name.endsWith(".test.mjs"))files.push(path);
  }
  return files;
}
const files=(await Promise.all(roots.map(collect))).flat().sort();
if(!files.length)throw new Error("No extension/core tests found");
const result=spawnSync(process.execPath,["--test",...files],{stdio:"inherit"});
if(result.error)throw result.error;
process.exitCode=result.status??1;
