"""Target-only post-hoc diagnosis and public aggregates. Never called by inference."""
from collections import Counter
import csv
import json
from pathlib import Path
import numpy as np

from ..vf50_stgr.common import GROUP_NAMES,GROUPS,write_json,digest
from ..vf50_stgr.metrics import aggregate_scores
from .data import load,CONFIG,HERE


def diagnose(root,name,output_name=None):
    root=Path(root);folder=root/('dev-'+name);out=root/('diagnosis-'+(output_name or name));out.mkdir(exist_ok=False)
    counts=Counter();wrong_methods=Counter();oracle_raw=oracle_refined=oracle_ranked=eligible_slots=semantic_alias=wrong_driver=reloss=0
    m2_total=m2_wrong=shadow_flags=shadow_true=0;longest=0
    for info,data,_ in load(root,'dev'):
        result=json.loads((folder/(info['id']+'-output.json')).read_text());previous=np.zeros(50,bool);run=np.zeros(50,int)
        with open(out/(info['id']+'.csv'),'x',encoding='utf-8',newline='') as file:
            writer=csv.DictWriter(file,fieldnames=['frame','semantic_id','eligible','accepted','correct','oracle_raw','oracle_refined','oracle_ranked','reloss','reason']);writer.writeheader()
            for t,row in enumerate(result['rows']):
                if t==0:continue
                positions=np.array([[np.nan,np.nan] if p is None else p for p in row['prediction']]);error=np.linalg.norm(positions-data['gt'][t],axis=-1)
                baseline=np.isfinite(data['m2'][t]).all(-1);correct=np.isfinite(positions).all(-1)&data['eligible'][t]&(error<=5)
                m2_total+=int((baseline&data['eligible'][t]).sum());bad=baseline&data['eligible'][t]&(np.linalg.norm(data['m2'][t]-data['gt'][t],axis=-1)>5);m2_wrong+=int(bad.sum())
                for alert in row.get('shadow',[]):shadow_flags+=1;shadow_true+=int(bad[alert['id']])
                for i in np.flatnonzero(~baseline):
                    eligible=bool(data['eligible'][t,i]);accepted=bool(np.isfinite(positions[i]).all());target=data['gt'][t,i]
                    raw=eligible and any(np.linalg.norm(c['xy']-target)<=5 for c in row.get('generated_candidates',[[]]*50)[i])
                    refined=[c for c in row['candidates'][i] if eligible and c['xy'] is not None and np.linalg.norm(c['xy']-target)<=5]
                    ranked=eligible and any(np.linalg.norm(c['xy']-target)<=5 for c in row['ranked_candidates'][i])
                    if not eligible:reason='negative_accept' if accepted else 'negative_reject'
                    elif correct[i]:reason='correct_recovery'
                    elif accepted and ranked:reason='ranking_selected_wrong_despite_safe_correct_candidate'
                    elif refined:
                        reasons={c['reason'] for c in refined}
                        gate=next((key for key in ('image_gate','semantic_geometry_gate','uncertainty_gate','lineage_gate','neural_gate','candidate_conflict','final_coordinate_gate','depth_gate') if key in reasons),'selection_rejection')
                        reason='correct_candidate_rejected_'+gate
                    elif raw:reason='correct_raw_lost_in_search_or_pruning'
                    else:reason='no_correct_candidate_generated'
                    counts[reason]+=1
                    if eligible:
                        eligible_slots+=1;oracle_raw+=int(raw);oracle_refined+=bool(refined);oracle_ranked+=int(ranked)
                    re_lost=bool(previous[i] and eligible and not correct[i]);reloss+=re_lost
                    if accepted and eligible and not correct[i]:
                        candidate=next((c for c in row['accepted'] if c['id']==i),None)
                        if candidate:wrong_methods[candidate['method']]+=1
                        others=np.linalg.norm(data['gt'][t]-positions[i],axis=-1);others[i]=np.inf
                        if np.nanmin(others)<=2:semantic_alias+=1
                        if info['family']=='distractor' and info['frames']//4<=t<info['frames']//2 and np.linalg.norm(positions[i]-(target+[65,0]))<=5:wrong_driver+=1
                    run[i]=run[i]+1 if correct[i] and eligible else 0;longest=max(longest,int(run[i]))
                    writer.writerow(dict(frame=t,semantic_id=i,eligible=eligible,accepted=accepted,correct=bool(correct[i]),oracle_raw=bool(raw),
                        oracle_refined=bool(refined),oracle_ranked=bool(ranked),reloss=re_lost,reason=reason))
                previous=correct&~baseline&data['eligible'][t]
    summary={'slot_causes':dict(counts),'unit':'exclusive per M2-lost frame/semantic slot; oracle is evaluator only',
        'eligible_lost':eligible_slots,'oracle_raw_recall':oracle_raw/eligible_slots if eligible_slots else None,
        'oracle_refined_recall':oracle_refined/eligible_slots if eligible_slots else None,'oracle_safe_rankable_recall':oracle_ranked/eligible_slots if eligible_slots else None,
        'reloss_transitions':reloss,'longest_correct_recovery_run_frames':longest,'wrong_proposal_methods':dict(wrong_methods),
        'semantic_alias_proxy':semantic_alias,'semantic_alias_note':'wrong own-ID position within 2px of another eligible target; coincident correct points are not errors',
        'wrong_driver_same_id_duplicate_proxy':wrong_driver,'driver_note':'procedural +65px duplicate, active interval only; lower bound, not a complete face association benchmark',
        'm2_shadow':{'eligible_valid':m2_total,'wrong_over_5px':m2_wrong,'motion_alerts':shadow_flags,'alerts_true_wrong':shadow_true},
        'causality_note':'Method/source tags describe the wrong proposal, not proven physical causes of wrong registration/deformation/reference'}
    write_json(out/'summary.json',summary);return summary


def aggregates(root,output=None):
    root=Path(root);read=lambda p:json.loads((root/p).read_text());selection=read('training/selection-final.json');final=selection['selected']
    names=['stable-geometry','finalist-'+final['name'],'final-no-temporal','final-no-registration','final-no-local','final-fixed-bank','final-no-joint','final-mls']
    label=Path(output).name if output else 'reports'
    diagnostics={name:diagnose(root,name,label+'-'+name) for name in names}
    phase1=read('phase1/comparison.json');legacy=read('legacy-dev/report.json');table={}
    for name,row in legacy.items():
        if isinstance(row,dict) and 'summary' in row:table[name]=row['summary']
    for version,row in phase1.items():table['Geometry_'+version]=row['summary']
    for name in names:table[name]=read('dev-'+name+'/report.json')['summary']
    groups={};id7={};episodes={}
    for name in names[:2]:
        report=read('dev-'+name+'/report.json')
        groups[name]={g:aggregate_scores([r['groups'][g] for r in report['sequences']]) for g in GROUP_NAMES}
        id7[name]=aggregate_scores([r['per_id']['7'] for r in report['sequences']])
        episodes[name]=[{k:r[k] for k in ('sequence','family','episodes')} for r in report['sequences']]
        for r in episodes[name]:r['episodes']={k:v for k,v in r['episodes'].items() if k!='episodes'}
    calibration=read('closed-loop-calibration-final.json')
    result={'status':'NO_GO','phase1':{k:{key:v[key] for key in ('summary','runtime_ms','slot_atlas','oracle_candidate_recall','oracle_support')} for k,v in phase1.items()},
        'comparison':table,'diagnostics':diagnostics,'groups':groups,'id7':id7,'episodes':episodes,'selection':{
            'name':final['name'],'parameters':final['parameters'],'trials':[{k:r[k] for k in ('name','parameters','training_seconds','device','dev','utility')} for r in selection['trials']],
            'continuations':[{k:r[k] for k in ('name','parameters','training_seconds','dev','utility')} for r in selection.get('continuations',[])],
            'localization':selection['localization'],'residual_enabled':False},'calibration':calibration,
        'ablation_limit':'Removal sweeps and final full/finalists all use the final numerical kernel, fresh end-to-end sessions. The six preliminary architecture screens precede the final registration correctness fix; only two finalists were rechecked after it.',
        'neural_parity':read('neural-parity.json'),'node120':read('performance/node-120.json'),'node600':read('performance/node-600.json'),
        'locked':{'generated':False,'opened':False,'reason':'dev/calibration did not meet registered usefulness/risk gates'},
        'pilot':'NOT_MEASURED','browser':'BLOCKED_NOT_MEASURED','independently_verified':False,'production_approved':False}
    out=Path(output) if output else HERE/'reports';out.mkdir(exist_ok=False);write_json(out/'summary.json',result)
    with open(out/'comparison.csv','x',newline='',encoding='utf-8') as file:
        writer=csv.DictWriter(file,fieldnames=['method',*next(iter(table.values())).keys()]);writer.writeheader()
        for name,row in table.items():writer.writerow({'method':name,**row})
    return result
