"""Reuse V1 GNN/GAT/GRU/TCN and FP32 runtime with V2.1 listwise candidate semantics."""
import os
os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG',':4096:8')
from dataclasses import asdict
import json
from pathlib import Path
import time
import numpy as np
import torch
from torch.nn import functional as F
from torch.utils.data import Dataset,DataLoader

from ..vf50_stgr.common import seed_all,write_json,digest,canonical_hash
from ..vf50_stgr.models import VF50STGR,ModelConfig
from ..vf50_stgr.export import asset_from_model
from .data import CONFIG,load
from .experiment import rollout

FEATURE_NAMES=['x','y','vx','vy','ax','ay','pred_dx','pred_dy','sigma','since_image','sender_reliability','missing',
    *[name for j in range(4) for name in (f'c{j}_ncc',f'c{j}_margin',f'c{j}_dx',f'c{j}_dy')],
    'since_m2','since_independent','dependency_depth','attempts','m2_source','machine_source','independent_source','neighbor_reliability','candidate_disagreement']


class RolloutWindows(Dataset):
    def __init__(self,root,split,source,window=8):
        self.rows=[];self.index=[];self.window=window
        for info,data,_ in load(root,split):
            output=json.loads((Path(root)/source/(info['id']+'-output.json')).read_text())
            frames=output['rows'];x=np.array([r['features'] for r in frames],np.float32)
            rank=np.full((len(frames),50),4,np.int64);base=np.full((len(frames),50,2),np.nan,np.float32);has=np.zeros(rank.shape,bool)
            for t,row in enumerate(frames):
                for i,options in enumerate(row.get('ranked_candidates',[[]]*50)):
                    if not options:continue
                    errors=[np.linalg.norm(np.array(c['xy'])-data['gt'][t,i]) for c in options]
                    if data['eligible'][t,i] and min(errors)<=5:
                        rank[t,i]=int(np.argmin(errors));base[t,i]=options[rank[t,i]]['xy']
                    else:base[t,i]=options[0]['xy']
                    has[t,i]=True
            row={'x':x,'rank':rank,'base':base,'gt':data['gt'],'eligible':data['eligible'],'visibility':data['visibility'],
                'mask':has&~np.isfinite(data['m2']).all(-1),'scale':float(np.linalg.norm((data['gt'][0,14]+data['gt'][0,18]-data['gt'][0,22]-data['gt'][0,26])/2))}
            prediction=np.array([[[np.nan,np.nan] if p is None else p for p in r['prediction']] for r in frames])
            row['hard']=(rank<4)&~(np.isfinite(prediction).all(-1)&(np.linalg.norm(prediction-data['gt'],axis=-1)<=5))
            self.rows.append(row);self.index.extend((len(self.rows)-1,t) for t in range(1,len(frames),2))

    def __len__(self):return len(self.index)
    def __getitem__(self,index):
        sequence,t=self.index[index];r=self.rows[sequence];indexes=np.arange(t-self.window+1,t+1);valid=indexes>=0;selected=np.maximum(indexes,0)
        batch={key:torch.from_numpy(r[key][selected].copy()) for key in ('x','rank','base','gt','eligible','visibility','mask','hard')}
        batch['time_mask']=torch.from_numpy(valid);batch['mask'][~batch['time_mask']]=False
        batch['scale']=torch.tensor(r['scale'],dtype=torch.float32);batch['x'][~batch['time_mask']]=0
        return batch


def losses(output,batch):
    mask=batch['mask']&batch['time_mask'][:,:,None]
    ce=F.cross_entropy(output['rejection'].reshape(-1,5),batch['rank'].reshape(-1),reduction='none').reshape_as(mask)
    # Wrong-location/negative candidate rejection is costlier; samples without
    # candidates don't dominate ranking by teaching the network to always abstain.
    weight=torch.where(batch['rank']==4,5.,1.).to(ce.dtype)
    weight=weight*torch.where(batch.get('hard',torch.zeros_like(mask)),2.,1.)
    ranking=(ce*weight*mask).sum()/mask.sum().clamp_min(1)
    scale=batch['scale'][:,None,None,None];delta=(torch.nan_to_num(batch['gt']-batch['base']))/scale
    coordinate=mask&batch['eligible']&torch.isfinite(batch['base']).all(-1)&(batch['rank']<4)&(delta.abs().max(-1).values*scale[...,0]<=3)
    def mean(value,m):
        while m.ndim<value.ndim:m=m.unsqueeze(-1)
        return torch.where(m,value,torch.zeros_like(value)).sum()/m.expand_as(value).sum().clamp_min(1)
    localization=mean(F.smooth_l1_loss(output['residual'],delta,reduction='none'),coordinate)
    nll=.5*(output['log_variance']+(output['residual']-delta).square()*torch.exp(-output['log_variance']))
    uncertainty=mean(nll,coordinate)
    vis=F.cross_entropy(output['visibility'].reshape(-1,3),batch['visibility'].reshape(-1),reduction='none').reshape_as(mask)
    visibility=mean(vis,batch['time_mask'][:,:,None].expand_as(mask))
    velocity=(output['residual']-delta)[:,1:]-(output['residual']-delta)[:,:-1]
    temporal=mean(velocity.square(),coordinate[:,1:]&coordinate[:,:-1])
    total=ranking+5*localization+.02*uncertainty+.05*visibility+.1*temporal
    if not torch.isfinite(total):raise FloatingPointError('Nonfinite loss')
    return total


def export(model,path,checkpoint,trial):
    asset=asset_from_model(model,{'checkpoint_sha256':digest(checkpoint)})
    asset['version']='vf50-stgr-2.1.0-research'
    asset['features']=FEATURE_NAMES
    asset['v21']={'features':'geometry-candidates-74-v1','config_hash':canonical_hash(CONFIG),'candidate_slots':4,
        'ranking_classes':'0..3 current candidate index; 4 reject all','trial':trial,'topology_sha256':digest('scripts/vf50_bp1_labels.json')}
    write_json(path,asset)


def train(root):
    root=Path(root);folder=root/'training';folder.mkdir(exist_ok=False);seed_all(21)
    device='cuda' if torch.cuda.is_available() else 'cpu'
    # Actually allocate and run a CUDA operation before claiming the device.
    if device=='cuda':
        try:assert torch.isfinite(torch.ones(1,device=device)*2).all()
        except Exception:device='cpu'
    trainset=RolloutWindows(root,'train','train-geometry-clock');dev=RolloutWindows(root,'dev','dev-persistent-clock')
    loader=DataLoader(trainset,batch_size=16,shuffle=True,generator=torch.Generator().manual_seed(21))
    validation=DataLoader(dev,batch_size=32)
    configs=[ModelConfig('none','none'),ModelConfig('gnn','none'),ModelConfig('gnn','gru'),ModelConfig('gnn','tcn'),ModelConfig('gat','gru'),ModelConfig('gnn','gru',depth=2)]
    names=['MLP','GNN','GNN_GRU','GNN_TCN','GAT_GRU','STGR_2layer']
    write_json(folder/'budget.json',{'max_trials':6,'max_epochs':24,'max_seconds_each':90,'device':device,'source':'true online geometry rollout features; evaluator targets separate','holdout_access':False})
    results=[]
    for trial,(name,config) in enumerate(zip(names,configs)):
        seed_all(21+trial);model=VF50STGR(config).to(device);optimizer=torch.optim.AdamW(model.parameters(),lr=.003)
        started=time.monotonic();best=float('inf');history=[];stale=0;checkpoint=folder/(name+'.pt')
        for epoch in range(24):
            model.train();values=[]
            for b in loader:
                b={k:v.to(device) for k,v in b.items()};optimizer.zero_grad(set_to_none=True)
                loss=losses(model(b['x'],b['time_mask']),b);loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True);optimizer.step();values.append(float(loss.detach()))
                if time.monotonic()-started>90:break
            model.eval();v=[]
            with torch.no_grad():
                for b in validation:
                    b={k:x.to(device) for k,x in b.items()};v.append(float(losses(model(b['x'],b['time_mask']),b)))
            value=float(np.mean(v));history.append({'epoch':epoch,'train_loss':float(np.mean(values)),'dev_loss':value})
            if value<best-1e-5:
                best=value;stale=0;torch.save({'state':model.state_dict(),'config':asdict(config),'name':name,'config_hash':canonical_hash(CONFIG)},checkpoint)
            else:stale+=1
            if stale>=4 or time.monotonic()-started>90:break
        state=torch.load(checkpoint,map_location='cpu',weights_only=True);cpu=VF50STGR(config);cpu.load_state_dict(state['state']);cpu.eval();asset=folder/(name+'.json');export(cpu,asset,checkpoint,name)
        report=rollout(root,'dev','model-'+name,asset=asset,policy={'threshold':.5,'sigma':5})
        summary=report['summary'];utility=summary['tp']-25*(summary['wrong_location']+summary['false_accept'])
        result={'name':name,'parameters':cpu.parameter_count,'history':history,'training_seconds':time.monotonic()-started-report['elapsed_seconds'],
            'device':device,'asset':str(asset.relative_to(root)),'asset_sha256':digest(asset),'checkpoint_sha256':digest(checkpoint),'dev':summary,'utility':utility}
        results.append(result);write_json(folder/(name+'-result.json'),result)
        print(f'trained {name} params={cpu.parameter_count} device={device} utility={utility}',flush=True)
    selected=max(results,key=lambda r:(r['utility'],-r['parameters']))
    # Localization on exactly the same dev candidate support. This diagnostic
    # cannot substitute for actual post-residual closed-loop revalidation.
    model=VF50STGR(ModelConfig(**torch.load(folder/(selected['name']+'.pt'),map_location='cpu',weights_only=True)['config']))
    model.load_state_dict(torch.load(folder/(selected['name']+'.pt'),map_location='cpu',weights_only=True)['state']);model.eval()
    geometry=[];residual=[]
    with torch.no_grad():
        for b in validation:
            out=model(b['x'],b['time_mask']);mask=b['mask']&b['eligible']&torch.isfinite(b['base']).all(-1)&(b['rank']<4)
            error=b['base']-b['gt'];corrected=error+out['residual']*b['scale'][:,None,None,None]
            geometry.extend(torch.linalg.vector_norm(error,dim=-1)[mask].tolist());residual.extend(torch.linalg.vector_norm(corrected,dim=-1)[mask].tolist())
    localization={'support_overlapping_windows':len(geometry),'geometry_mean_px':float(np.mean(geometry)) if geometry else None,
        'residual_mean_px':float(np.mean(residual)) if residual else None,'enabled':False,'note':'off unless additional exact-coordinate rollout improves localization and risk'}
    write_json(folder/'selection.json',{'trials':results,'selected':selected,'localization':localization,'residual_enabled':False})
    return selected


def refine_on_policy(root):
    """One data-aggregation iteration within original trial time/epoch caps."""
    root=Path(root);folder=root/'training';record=json.loads((folder/'selection.json').read_text());candidates=list(record['trials']);continuations=[]
    targets=[record['selected'],next(r for r in record['trials'] if r['name']=='GNN_GRU')]
    for original in targets:
        name=original['name'];remaining_epochs=min(8,24-len(original['history']));remaining_seconds=90-original['training_seconds']
        if remaining_epochs<=0 or remaining_seconds<=2:continue
        asset=root/original['asset'];rollout(root,'train','on-policy-'+name,asset=asset,policy={'threshold':.5,'sigma':5})
        trainset=RolloutWindows(root,'train','train-on-policy-'+name);dev=RolloutWindows(root,'dev','dev-model-'+name)
        loader=DataLoader(trainset,batch_size=16,shuffle=True,generator=torch.Generator().manual_seed(121));validation=DataLoader(dev,batch_size=32)
        state=torch.load(folder/(name+'.pt'),map_location='cpu',weights_only=True);config=ModelConfig(**state['config']);device=original['device']
        seed_all(121);model=VF50STGR(config).to(device);model.load_state_dict(state['state']);optimizer=torch.optim.AdamW(model.parameters(),lr=.001)
        started=time.monotonic();best=float('inf');history=[];checkpoint=folder/(name+'-on-policy.pt')
        for epoch in range(remaining_epochs):
            model.train();values=[]
            for b in loader:
                b={k:v.to(device) for k,v in b.items()};optimizer.zero_grad(set_to_none=True);value=losses(model(b['x'],b['time_mask']),b)
                value.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True);optimizer.step();values.append(float(value.detach()))
                if time.monotonic()-started>remaining_seconds:break
            model.eval();v=[]
            with torch.no_grad():
                for b in validation:
                    b={k:x.to(device) for k,x in b.items()};v.append(float(losses(model(b['x'],b['time_mask']),b)))
            val=float(np.mean(v));history.append({'epoch':len(original['history'])+epoch,'train_loss':float(np.mean(values)),'dev_policy_trace_loss':val})
            if val<best:
                best=val;torch.save({'state':model.state_dict(),'config':asdict(config),'name':name,'config_hash':canonical_hash(CONFIG)},checkpoint)
            if time.monotonic()-started>remaining_seconds:break
        training_seconds=time.monotonic()-started;state=torch.load(checkpoint,map_location='cpu',weights_only=True);cpu=VF50STGR(config);cpu.load_state_dict(state['state']);cpu.eval()
        exported=folder/(name+'-on-policy.json');export(cpu,exported,checkpoint,name+'-on-policy')
        report=rollout(root,'dev','on-policy-'+name,asset=exported,policy={'threshold':.5,'sigma':5});s=report['summary']
        result={**original,'name':name+'-on-policy','parent_trial':name,'history':original['history']+history,
            'training_seconds':original['training_seconds']+training_seconds,'asset':str(exported.relative_to(root)),
            'asset_sha256':digest(exported),'checkpoint_sha256':digest(checkpoint),'dev':s,'utility':s['tp']-25*(s['wrong_location']+s['false_accept'])}
        continuations.append(result);candidates.append(result)
        print(f'on-policy {name} TP={s["tp"]} WL={s["wrong_location"]} utility={result["utility"]}',flush=True)
    chosen=max(candidates,key=lambda r:(r['utility'],-r['parameters']))
    final={**record,'continuations':continuations,'selected':chosen,'note':'Six architecture trials; two continued on self-policy rollouts within original <=24 epochs/90 training seconds per architecture. No locked access.'}
    write_json(folder/'selection-rollout.json',final);return final
