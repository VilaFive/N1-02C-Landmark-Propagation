"""Python controller for the identical browser-safe engine and target-only scorer."""
from collections import Counter
import csv
import json
from pathlib import Path
import subprocess
import time
import numpy as np

from ..vf50_stgr.common import ROOT,digest,write_json,canonical_hash
from ..vf50_stgr.metrics import detailed_scores,aggregate_scores,bootstrap_sequences
from ..vf50_stgr_v2.experiments import episode_scores
from .data import HERE,CONFIG,load


def xy_list(array):
    return [[p.tolist() if np.isfinite(p).all() else None for p in row] for row in array]


def rollout(root,split,name,*,asset=None,policy=None,ablation=None):
    root=Path(root);folder=root/(split+'-'+name);folder.mkdir(exist_ok=False)
    metrics=[];timings=[];stages={k:[] for k in ('geometry','matching','neural','qc_state')};atlas=Counter();oracle=0;positive=0;peak=0;started=time.monotonic()
    for info,data,pixels in load(root,split):
        if time.monotonic()-started>CONFIG['budgets']['benchmark_seconds']:raise TimeoutError('Rollout budget')
        identity=[info['id'],'synthetic-driver',1,info['seed_hash'],'synthetic-r1'];policy={**(policy or {}),'config_hash':canonical_hash(CONFIG)}
        request={'schema':'vf50-stgr-v21-session-input','pixels':str((root/info['id']/'frames.rgba').resolve()),
            'pixels_sha256':info['pixels_sha256'],'width':info['width'],'height':info['height'],'frames':info['frames'],
            'seed':data['gt'][0].tolist(),'m2':xy_list(data['m2']),'identity':identity,'config':CONFIG,'policy':policy,'ablation':ablation or {},
            'seedOutside':np.flatnonzero(data['visibility'][0]==2).tolist()}
        if asset:request.update(asset=str(Path(asset).resolve()),asset_sha256=digest(asset))
        write_json(folder/(info['id']+'-request.json'),request)
        output=folder/(info['id']+'-output.json')
        subprocess.run(['node',str(HERE/'runtime/run.mjs'),str(folder/(info['id']+'-request.json')),str(output)],cwd=ROOT,check=True,timeout=600)
        result=json.loads(output.read_text());prediction=np.array([[[np.nan,np.nan] if p is None else p for p in r['prediction']] for r in result['rows']])
        if not np.array_equal(prediction[np.isfinite(data['m2']).all(-1)],data['m2'][np.isfinite(data['m2']).all(-1)]):raise AssertionError('M2 changed')
        metric=detailed_scores(prediction[1:],{k:v[1:] for k,v in data.items()});metric.update(sequence=info['id'],family=info['family'],episodes=episode_scores(prediction,data))
        metrics.append(metric);timings.extend(r['milliseconds'] for r in result['rows'][1:]);peak=max(peak,result['memory']['peak_rss_kib'])
        for r in result['rows'][1:]:
            for key in stages:stages[key].append(r['stages'][key])
        with open(folder/(info['id']+'-slot-atlas.csv'),'x',encoding='utf-8',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=['frame','semantic_id','eligible','accepted','correct','oracle_raw','oracle_refined','reason']);writer.writeheader()
            for t,row in enumerate(result['rows']):
                if t==0:continue
                for i in range(50):
                    if np.isfinite(data['m2'][t,i]).all():continue
                    target=data['gt'][t,i];eligible=bool(data['eligible'][t,i]);accepted=np.isfinite(prediction[t,i]).all()
                    correct=eligible and accepted and np.linalg.norm(prediction[t,i]-target)<=5
                    raw=eligible and any(np.linalg.norm(c['xy']-target)<=5 for c in row.get('generated_candidates',[[]]*50)[i])
                    good=[c for c in row['candidates'][i] if eligible and c['xy'] is not None and np.linalg.norm(c['xy']-target)<=5]
                    refined=bool(good)
                    if not eligible:reason='negative_accept' if accepted else 'negative_reject'
                    elif correct:reason='correct_recovery'
                    elif accepted:reason='ranking_wrong' if refined else 'wrong_proposal'
                    elif refined:reason='correct_candidate_'+next((c['reason'] for c in good if c['reason']!='no_match'),'rejected')
                    elif raw:reason='correct_raw_lost_in_search_or_budget'
                    else:reason='no_correct_candidate'
                    atlas[reason]+=1
                    if eligible:positive+=1;oracle+=int(raw or refined)
                    writer.writerow(dict(frame=t,semantic_id=i,eligible=eligible,accepted=bool(accepted),correct=bool(correct),oracle_raw=bool(raw),oracle_refined=refined,reason=reason))
        print(f'{split}/{name}/{info["id"]} TP={metric["tp"]}/{metric["lost_eligible"]} WL={metric["wrong_location"]} FA={metric["false_accept"]} p50={np.median([r["milliseconds"] for r in result["rows"]]):.1f}ms',flush=True)
    report={'summary':aggregate_scores(metrics),'sequences':metrics,'sequence_ci':bootstrap_sequences(metrics),'slot_atlas':dict(atlas),
        'oracle_candidate_recall':oracle/positive if positive else None,'oracle_support':positive,
        'runtime_recovery_ms':{'p50':float(np.median(timings)),'p95':float(np.quantile(timings,.95))},
        'stages_ms':{k:{'p50':float(np.median(v)),'p95':float(np.quantile(v,.95))} for k,v in stages.items()},
        'peak_rss_kib':peak,'elapsed_seconds':time.monotonic()-started,'ablation':ablation or {},'policy':policy,
        'calibration_mode':'fresh full causal session per sequence, own model acceptance/state/bank feedback',
        'source_hashes':{p.relative_to(HERE).as_posix():digest(p) for p in HERE.rglob('*') if p.is_file() and p.suffix in ('.py','.mjs','.json') and '__pycache__' not in str(p)},
        'status':'INTERNAL_SYNTHETIC_RESEARCH','production_approved':False}
    write_json(folder/'report.json',report);return report
