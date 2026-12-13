"""Python reference for the browser temporal kernel. Clocks have distinct meanings."""
import math


class LandmarkMemory:
    def __init__(self,max_depth=3,max_independent_age=24,max_sigma=5):
        self.max_depth=max_depth;self.max_independent_age=max_independent_age;self.max_sigma=max_sigma
        self.points=[dict(xy=None,velocity=[0.,0.],acceleration=[0.,0.],velocity_ready=False,
            position_frame=None,last_m2=None,last_image=None,last_independent=None,updated=None,
            sigma=.5,depth=0,successes=0,failures=0,episode=0,state='UNRESOLVED',reference=None) for _ in range(50)]

    def age(self,i,frame,kind):
        field={'m2':'last_m2','image':'last_image','independent':'last_independent'}[kind]
        previous=self.points[i][field]
        return frame-previous if previous is not None else None

    def observe(self,i,xy,frame,*,source='machine',parent_depth=0,independent=False,reference=None,sigma=.5):
        p=self.points[i]
        if p['updated'] is not None and frame<=p['updated']:raise ValueError('Duplicate/noncausal update')
        if len(xy)!=2 or not all(math.isfinite(v) for v in xy) or not math.isfinite(sigma) or sigma<0:
            raise ValueError('Invalid measurement')
        if source not in ('m2','human-reference','machine','independent-revalidated'):raise ValueError('Invalid source')
        if independent and source=='machine':raise ValueError('Machine lineage is not independent evidence')
        depth=0 if independent or source=='m2' else parent_depth+1
        if depth>self.max_depth:return False
        if p['xy'] is not None:
            dt=frame-p['position_frame'];measured=[(xy[k]-p['xy'][k])/dt for k in range(2)]
            previous=p['velocity'][:]
            p['velocity']=measured if not p['velocity_ready'] else [.6*previous[k]+.4*measured[k] for k in range(2)]
            p['acceleration']=[max(-1.,min(1.,.5*p['acceleration'][k]+.5*(p['velocity'][k]-previous[k])/dt)) if p['velocity_ready'] else 0. for k in range(2)]
            p['velocity_ready']=True
        p.update(xy=list(map(float,xy)),position_frame=frame,updated=frame,depth=depth,sigma=sigma,
                 reference=reference,failures=0,successes=p['successes']+1,state='TRACKED' if source=='m2' else 'MACHINE_RECOVERED')
        if source=='m2':p['last_m2']=frame
        else:p['last_image']=frame
        if independent:p['last_independent']=frame;p['last_image']=frame
        return True

    def fail(self,i,frame):
        p=self.points[i]
        if p['updated'] is not None and frame<=p['updated']:raise ValueError('Duplicate/noncausal update')
        if p['failures']==0:p['episode']+=1
        p.update(updated=frame,failures=p['failures']+1,successes=0,state='TEMPORARILY_LOST')

    def forecast(self,i,frame):
        p=self.points[i]
        if p['xy'] is None:return None
        dt=frame-p['position_frame']
        if dt<0:raise ValueError('Future state in causal forecast')
        independent_age=self.age(i,frame,'independent')
        sigma=math.sqrt(p['sigma']**2+.3*dt*dt+.02*(independent_age or 0))
        m2_age=self.age(i,frame,'m2')
        stale_evidence=independent_age is None or independent_age>self.max_independent_age
        if p['depth']>=self.max_depth or sigma>self.max_sigma or (stale_evidence and (m2_age is None or m2_age>self.max_independent_age)):return None
        return {'xy':[p['xy'][k]+p['velocity'][k]*dt+.5*p['acceleration'][k]*dt*dt for k in range(2)],
                'sigma':sigma,'depth':p['depth'],'dt':dt,'independent_age':independent_age}
