"""Closed-loop policies only. Abstention is not a useful successful policy."""
import json
from pathlib import Path
from ..vf50_stgr.common import write_json,digest,canonical_hash
from .data import CONFIG,HERE
from .experiment import rollout


def qualifies(summary):
    return bool(summary['tp']>0 and (summary['recovery_precision'] or 0)>=CONFIG['risk']['precision_min'] and
        (summary['recovery_recall'] or 0)>=CONFIG['risk']['useful_recall_min'] and summary['false_accept']==0 and summary.get('wrong_driver',0)==0)


def calibrate(root):
    root=Path(root);selection=json.loads((root/'training/selection.json').read_text());chosen=selection['selected'];asset=root/chosen['asset']
    reports=[]
    for policy in CONFIG['policies']:
        model=None if policy['name']=='geometry' else asset
        report=rollout(root,'calibration','closed-'+policy['name'],asset=model,policy=policy)
        reports.append({'policy':policy,'summary':report['summary'],'qualified':qualifies(report['summary']),
            'oracle_candidate_recall':report['oracle_candidate_recall'],'report_sha256':digest(root/('calibration-closed-'+policy['name'])/'report.json')})
    feasible=[r for r in reports if r['qualified']];dev_qualified=qualifies(chosen['dev'])
    result={'schema':'vf50-stgr-v21-closed-loop-calibration','policies':reports,'dev_qualified':dev_qualified,
        'calibration_qualified':bool(feasible),'selected_policy':max(feasible,key=lambda r:r['summary']['tp'])['policy'] if feasible else None,
        'status':'RISK_QUALIFIED_INTERNAL_RESEARCH' if feasible and dev_qualified else 'NO_GO',
        'locked_status':'ELIGIBLE_FOR_SINGLE_INTERNAL_OPENING' if feasible and dev_qualified else 'NOT_GENERATED_NOT_OPENED',
        'all_abstain_is_success':False,'threshold_replay_used_for_selection':False,'production_approved':False,
        'asset_sha256':digest(asset),'config_hash':canonical_hash(CONFIG)}
    write_json(root/'closed-loop-calibration.json',result)
    if feasible and dev_qualified:
        source={p.relative_to(HERE).as_posix():digest(p) for p in HERE.rglob('*') if p.is_file() and p.suffix in ('.py','.mjs','.json') and '__pycache__' not in str(p)}
        write_json(root/'risk-qualified-freeze.json',{'source_hashes':source,'asset_sha256':digest(asset),'config_hash':canonical_hash(CONFIG),
            'selected_policy':result['selected_policy'],'independent':False,'production_approved':False})
    return result
