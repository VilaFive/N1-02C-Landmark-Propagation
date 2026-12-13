import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
import numpy as np

from research.tracking.vf50_stgr.common import ROOT,canonical_hash
from research.tracking.vf50_stgr_v21.data import CONFIG,HERE
from research.tracking.vf50_stgr_v21.temporal import LandmarkMemory


class InteropTests(unittest.TestCase):
    def run_node(self,folder,request,name):
        path=Path(folder)/(name+'-input.json');out=Path(folder)/(name+'-output.json')
        path.write_text(json.dumps(request),encoding='utf-8')
        subprocess.run(['node',str(HERE/'runtime/run.mjs'),str(path),str(out)],cwd=ROOT,check=True,capture_output=True,timeout=60)
        return json.loads(out.read_text())

    def test_temporal_state_and_forecasts_python_js(self):
        operations=[{'kind':'observe','id':7,'frame':0,'xy':[20,40],'options':{'source':'m2','independent':True}},
            {'kind':'observe','id':7,'frame':1,'xy':[22,40],'options':{'source':'m2'}}]
        operations +=[{'kind':'fail','id':7,'frame':t} for t in range(2,6)]
        operations.append({'kind':'observe','id':7,'frame':6,'xy':[32,40],'options':{'source':'human-reference','independent':True}})
        memory=LandmarkMemory()
        for o in operations:
            if o['kind']=='fail':memory.fail(o['id'],o['frame'])
            else:memory.observe(o['id'],o['xy'],o['frame'],**o['options'])
        with tempfile.TemporaryDirectory() as folder:
            actual=self.run_node(folder,{'schema':'vf50-stgr-v21-temporal-parity','operations':operations,'queries':[{'id':7,'frame':9}],'config':{}},'temporal')
        self.assertEqual(actual['points'],memory.points)
        np.testing.assert_allclose(actual['forecasts'][0]['xy'],memory.forecast(7,9)['xy'],atol=1e-10)
        self.assertAlmostEqual(actual['forecasts'][0]['sigma'],memory.forecast(7,9)['sigma'],places=10)

    def test_canonical_engine_full_proposal_feature_state_replay_and_causality(self):
        rng=np.random.default_rng(87);w,h,frames=160,128,12
        gray=rng.integers(0,256,(h,w),np.uint8);pixels=np.empty((frames,h,w,4),np.uint8);pixels[...,:3]=gray[None,:,:,None];pixels[...,3]=255
        seed=[[35+i%10*8,30+i//10*12] for i in range(50)]
        m2=[[p.copy() for p in seed] for _ in range(frames)]
        for t in range(4,frames):m2[t][7]=None
        with tempfile.TemporaryDirectory() as folder:
            raw=Path(folder)/'pixels.rgba';raw.write_bytes(pixels.tobytes())
            request={'schema':'vf50-stgr-v21-session-input','pixels':str(raw),'pixels_sha256':hashlib.sha256(raw.read_bytes()).hexdigest(),
                'width':w,'height':h,'frames':frames,'seed':seed,'m2':m2,'identity':['s','d',1,'seed','r'],'config':CONFIG,
                'policy':{'config_hash':canonical_hash(CONFIG)}}
            first=self.run_node(folder,request,'first');second=self.run_node(folder,request,'second')
            for a,b in zip(first['rows'],second['rows']):
                for key in ('prediction','features','state_digest','ranked_candidates','bank'):
                    self.assertEqual(a.get(key),b.get(key),key)
            pixels[7:,:,:,:3]=rng.integers(0,256,pixels[7:,:,:,:3].shape,np.uint8);raw.write_bytes(pixels.tobytes())
            request['pixels_sha256']=hashlib.sha256(raw.read_bytes()).hexdigest();third=self.run_node(folder,request,'changed-future')
            for a,b in zip(first['rows'][:7],third['rows'][:7]):
                for key in ('prediction','features','state_digest'):self.assertEqual(a[key],b[key])
        self.assertIsNotNone(first['rows'][-1]['prediction'][7])
        self.assertEqual(len(first['rows'][-1]['features'][7]),74)

    def test_no_useful_risk_policy_means_no_holdout(self):
        from research.tracking.vf50_stgr_v21.calibration import qualifies
        self.assertFalse(qualifies(dict(tp=0,recovery_precision=None,recovery_recall=0,false_accept=0)))
        self.assertFalse(qualifies(dict(tp=10,recovery_precision=1,recovery_recall=.01,false_accept=0)))
        self.assertFalse(qualifies(dict(tp=100,recovery_precision=1,recovery_recall=.7,false_accept=0,wrong_driver=1)))
        self.assertFalse(qualifies(dict(tp=100,recovery_precision=1,recovery_recall=.7,false_accept=0)))


if __name__=='__main__':unittest.main()
