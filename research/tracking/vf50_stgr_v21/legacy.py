"""M0/M1/M2, Geometry V2 and frozen V1 on the same new dev, with real diagnostics."""
import json
from pathlib import Path
import numpy as np
import torch
from ..vf50_stgr.common import ROOT,digest,write_json
from ..vf50_stgr.features import FeatureExtractor
from ..vf50_stgr.engine import load_model,raw_inference,gated_predictions
from ..vf50_stgr.metrics import detailed_scores,aggregate_scores
from .data import load


def compare(root):
    root=Path(root);folder=root/'legacy-dev';folder.mkdir(exist_ok=False);torch.set_num_threads(2)
    frozen=json.loads((ROOT/'.local/vf50-stgr/freeze-r1.json').read_text());checkpoint=Path(frozen['checkpoint'])
    if digest(checkpoint)!=frozen['checkpoint_sha256']:raise ValueError('Frozen V1 weights changed')
    model,_=load_model(checkpoint);scores={k:[] for k in ('M0','M1','M2','GeometryV2','STGR_V1')}
    for info,data,pixels in load(root,'dev'):
        extractor=FeatureExtractor();rows=[];tracking=json.loads((root/info['id']/'tracking.json').read_text())
        for t in range(info['frames']):
            rows.append(extractor.step(gray=pixels[t,:,:,0]/255.,anchor_gray=pixels[0,:,:,0]/255.,anchor=data['gt'][0],
                observed=data['m2'][t],diagnostics=tracking['diagnostics'][t],identity=(info['id'],'synthetic-driver',1,info['seed_hash'],'synthetic-r1'),
                frame_index=t,seed_visibility=data['visibility'][0]))
        arrays={**data,'x':np.stack([r['features'] for r in rows]),'base':np.stack([r['base'] for r in rows]),
            'evidence':np.stack([r['evidence'] for r in rows]),'scale':np.array([r['scale'] or np.nan for r in rows])}
        raw=raw_inference(model,arrays,frozen['window'],frozen['ablation'])
        v1,_=gated_predictions(arrays,raw,frozen['threshold'],frozen['sigma_limit'],frozen['ablation'])
        geom,_=gated_predictions(arrays,{'residual':np.zeros_like(data['m2']),'confidence':np.ones(data['eligible'].shape),'sigma':np.zeros(data['eligible'].shape)},0)
        predictions={'M0':data['m0'],'M1':data['m1'],'M2':data['m2'],'GeometryV2':geom,'STGR_V1':v1}
        np.savez_compressed(folder/(info['id']+'.npz'),**predictions)
        for name,prediction in predictions.items():
            metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()});metric['sequence']=info['id'];scores[name].append(metric)
        print('legacy comparator',info['id'],'complete',flush=True)
    report={k:{'summary':aggregate_scores(v),'sequences':v} for k,v in scores.items()}
    report['protocol']='Exact V1 weights/config; new targets only, real FB/coarse diagnostics; legacy pre-residual gate retained. All frames 256x192. No old locked dataset/predictions read.'
    write_json(folder/'report.json',report);return report
