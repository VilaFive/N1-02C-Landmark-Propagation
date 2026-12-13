"""Ignored local-only benchmark/demo/parity assets. No raw artifacts go to Git."""
import json
from pathlib import Path
import shutil
import subprocess
import numpy as np
import torch

from ..vf50_stgr.common import ROOT,digest,write_json,canonical_hash
from ..vf50_stgr.models import VF50STGR,ModelConfig
from ..vf50_stgr_v2.dataset import render
from .data import HERE,CONFIG,load


def selection(root):
    root=Path(root)
    for name in ('selection-final.json','selection-rollout.json','selection.json'):
        path=root/'training'/name
        if path.exists():return json.loads(path.read_text())
    raise FileNotFoundError('No trained selection')


def performance_fixture(root):
    root=Path(root);folder=root/'performance';folder.mkdir(exist_ok=False)
    seed=CONFIG['seed']+999999;images,gt,_,_,_=render(seed,600,256,192,'pose')
    pixels=folder/'frames.rgba';pixels.write_bytes(images.tobytes());chosen=selection(root)['selected'];asset=root/chosen['asset']
    # JSON.stringify uses the same numeric representation as the seed read by JS.
    write_json(folder/'seed.json',gt[0].tolist())
    code="import fs from 'node:fs';import{createHash}from'node:crypto';const seed=JSON.parse(fs.readFileSync(process.argv[1]));process.stdout.write(createHash('sha256').update(JSON.stringify(seed)).digest('hex'));"
    # Use an owned script file, not shell-quoted JavaScript.
    script=folder/'seed-hash.mjs';script.write_text(code.replace('process.argv[1]','process.argv[2]'))
    seed_hash=subprocess.check_output(['node',str(script),str(folder/'seed.json')],text=True).strip()
    request={'sequenceId':'v21-performance-only','seed':gt[0].tolist(),'seed_hash':seed_hash,'frames':600,'width':256,'height':192,
        'pixels':str(pixels.resolve()),'pixels_sha256':digest(pixels),'asset':str(asset.resolve()),'asset_sha256':digest(asset),
        'config':CONFIG,'config_hash':canonical_hash(CONFIG),'purpose':'runtime only, not train/dev/calibration/locked accuracy selection',
        'renderer_seed':seed,'renderer_source_sha256':digest(HERE.parent/'vf50_stgr_v2/dataset.py')}
    write_json(folder/'request.json',request);return folder/'request.json'


def neural_parity(root):
    root=Path(root);out=root/'parity';out.mkdir(exist_ok=False);torch.set_num_threads(2);results=[]
    files=[root/r['asset'] for r in selection(root)['trials']]
    rng=np.random.default_rng(321)
    for path in files:
        asset=json.loads(path.read_text());model=VF50STGR(ModelConfig(**asset['config']));model.load_state_dict({k:torch.tensor(v,dtype=torch.float32) for k,v in asset['state'].items()});model.eval()
        x=rng.random((1,8,50,74),dtype=np.float32)
        with torch.no_grad():expected={k:v[0].numpy().tolist() for k,v in model(torch.tensor(x)).items()}
        request=out/(path.stem+'-input.json');write_json(request,{'features':x[0].tolist(),'expected':expected})
        result_path=out/(path.stem+'-result.json')
        subprocess.run(['node',str(HERE/'runtime/verify.mjs'),str(path),str(request),str(result_path)],cwd=ROOT,check=True)
        results.append(json.loads(result_path.read_text()))
    write_json(root/'neural-parity.json',{'architectures':results,'all_pass':all(r['pass'] for r in results),
        'max_error':max(r['max_abs_error'] for r in results),'scope':'Independent PyTorch CPU vs custom JS neural outputs. Geometry/features/state use one canonical JS engine, not independent Python ports.'})


def clean(array):
    return [[p.tolist() if np.isfinite(p).all() else None for p in row] for row in array]


def demo(root):
    root=Path(root);out=root/'demo';out.mkdir(exist_ok=False)
    shutil.copytree(HERE/'demo',out,dirs_exist_ok=True)
    runtime=out/'research/tracking/vf50_stgr_v21/runtime';runtime.mkdir(parents=True)
    shutil.copy2(HERE/'runtime/kernel.mjs',runtime/'kernel.mjs')
    shared=out/'research/tracking/vf50_stgr/runtime';shared.mkdir(parents=True)
    shutil.copy2(HERE.parent/'vf50_stgr/runtime/model.mjs',shared/'model.mjs')
    shutil.copytree(ROOT/'dist/packages/qc-core',out/'core')
    chosen=selection(root)['selected'];asset=root/chosen['asset'];shutil.copy2(asset,out/'model.json')
    info_list=[]
    for info,data,_ in load(root,'dev'):
        folder=out/info['id'];folder.mkdir();shutil.copy2(root/info['id']/'frames.rgba',folder/'frames.rgba')
        with np.load(root/'phase1/2.0.1'/(info['id']+'.npz')) as old:previous=old['prediction']
        with np.load(root/'legacy-dev'/(info['id']+'.npz')) as old:v1=old['STGR_V1']
        write_json(folder/'evaluation.json',{'gt':clean(data['gt']),'eligible':data['eligible'].tolist(),'v201':clean(previous),'v1':clean(v1)})
        info_list.append({k:info[k] for k in ('id','frames','width','height','seed_hash')})
    write_json(out/'manifest.json',{'config':CONFIG,'config_hash':canonical_hash(CONFIG),'sequences':info_list,'model_sha256':digest(out/'model.json'),
        'selected_model':chosen['name'],'status':'RESEARCH_NO_GO','browser_verified':False,'threshold':.5})
    return out
