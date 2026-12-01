"""Prepare approved local VF-50 tasks; credentials and datasets stay ignored.
No annotation is generated. Run from repository root after local-data permission.
"""
import json, math, argparse, time, csv
from pathlib import Path
from contextlib import ExitStack
import requests

GROUPS=[('longmaytrai',0,5,False),('longmayphai',5,5,False),('songmui',10,4,False),('mattrai',14,8,True),('matphai',22,8,True),('moingoai',30,12,True),('moitrong',42,8,True)]

def taxonomy():
    labels=[]
    for name,start,count,closed in GROUPS:
        coords=[(50+35*math.cos(math.pi+2*math.pi*i/count),50+20*math.sin(math.pi+2*math.pi*i/count)) if closed else (10+80*i/(count-1),50) for i in range(count)]
        if name=='songmui':coords=[(50,10+80*i/(count-1)) for i in range(count)]
        svg=[]
        for i in range(count if closed else count-1):
            j=(i+1)%count;x,y=coords[i];xx,yy=coords[j]
            svg.append(f'<line x1="{x}" y1="{y}" x2="{xx}" y2="{yy}" stroke="black" data-type="edge" data-node-from="{i+1}" data-node-to="{j+1}"/>')
        for i,(x,y) in enumerate(coords):
            svg.append(f'<circle r="1" cx="{x}" cy="{y}" stroke="black" fill="white" data-type="element node" data-node-id="{i+1}" data-element-id="{i+1}" data-label-name="{start+i}"/>')
        labels.append({'name':name,'type':'skeleton','attributes':[],'sublabels':[{'name':str(start+i),'type':'points','attributes':[]} for i in range(count)],'svg':''.join(svg)})
    return labels

def create_task(session,base,name,paths,assignee_id=None):
    body={'name':name,'labels':taxonomy(),'segment_size':500}
    if assignee_id:body['assignee_id']=assignee_id
    r=session.post(base+'/api/tasks',json=body,timeout=30);r.raise_for_status();task=r.json()
    with ExitStack() as stack:
        files=[(f'client_files[{i}]',(p.name,stack.enter_context(p.open('rb')),'image/png')) for i,p in enumerate(paths)]
        r=session.post(f'{base}/api/tasks/{task["id"]}/data',files=files,data={'image_quality':100,'sorting_method':'lexicographical','use_zip_chunks':'true'},timeout=180)
    r.raise_for_status()
    for _ in range(60):
        r=session.get(base+'/api/jobs',params={'task_id':task['id']},timeout=20);r.raise_for_status();jobs=r.json()['results']
        if jobs:break
        time.sleep(1)
    if not jobs:raise RuntimeError('Task preparation timed out')
    meta=session.get(f'{base}/api/tasks/{task["id"]}/data/meta',timeout=30);meta.raise_for_status();meta=meta.json()
    assert len(meta['frames'])==len(paths)
    assert [f['name'] for f in meta['frames']]==[p.name for p in paths]
    assert all(f['width']==1280 and f['height']==720 for f in meta['frames'])
    return {'task_id':task['id'],'job_id':jobs[0]['id'],'frames':len(paths),'url':f'{base}/tasks/{task["id"]}/jobs/{jobs[0]["id"]}'}

def main():
    p=argparse.ArgumentParser();p.add_argument('--approved-local-dmd',action='store_true');args=p.parse_args()
    base='http://localhost:8080';accounts=json.loads(Path('.local/vf043/accounts.json').read_text());sessions={}
    for role,a in accounts.items():
        s=requests.Session();s.headers['Authorization']='Token '+a['key'];sessions[role]=s
    tracker=sessions['tracker'].get(base+'/api/users/self').json()['id']
    out=Path('data/build_phase/cvat_jobs.json');records=json.loads(out.read_text()) if out.exists() else {}
    from PIL import Image,ImageDraw
    synthetic=Path('.local/vf043/synthetic');synthetic.mkdir(parents=True,exist_ok=True)
    for i in range(3):
        im=Image.new('RGB',(1280,720),'#b0b0b0');ImageDraw.Draw(im).ellipse((420+i*5,180,820+i*5,580),outline='black',width=4);im.save(synthetic/f'frame_{i:06d}.png')
    if 'synthetic' not in records:
        records['synthetic']=create_task(sessions['tracker'],base,'VF043 synthetic adapter validation',sorted(synthetic.glob('*.png')));out.write_text(json.dumps(records,indent=2));print('synthetic',records['synthetic'],flush=True)
    if args.approved_local_dmd:
        for sid in ['S01','S02']:
            for kind,role in [('sequence','tracker'),('gold','gold')]:
                key=sid+'_'+kind
                if key in records:continue
                paths=sorted((Path('data/build_phase')/sid/kind).glob('*.png'))
                assert len(paths)==(120 if kind=='sequence' else 4)
                records[key]=create_task(sessions[role],base,f'VilaFive {sid} '+('seed and sequence' if kind=='sequence' else 'independent GOLD - no tracker access'),paths)
                out.write_text(json.dumps(records,indent=2));print(key,records[key],flush=True)
    # Access control tested against actual job annotations as well as metadata.
    evidence=[]
    for key,v in records.items():
        for suffix in ['', '/annotations']:
            code=sessions['tracker'].get(f'{base}/api/jobs/{v["job_id"]}'+suffix,timeout=20).status_code
            expected=(403,404) if key.endswith('_gold') else (200,)
            assert code in expected,(key,suffix,code)
            evidence.append({'job':key,'resource':suffix or 'metadata','tracker_http':code})
    Path('data/build_phase/access_checks.json').write_text(json.dumps(evidence,indent=2));print('Tracker access checks passed',flush=True)

if __name__=='__main__':main()
