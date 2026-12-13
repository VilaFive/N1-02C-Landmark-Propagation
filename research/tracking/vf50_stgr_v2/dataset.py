"""Markerless procedural anatomy, 3D pose projection, real frozen M0/M1/M2.

No external assets, private data or V1 locked material. Targets never enter session.
"""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
import time

import numpy as np

from ..vf50_stgr.common import ROOT, GROUPS, canonical_hash, digest, topology, write_json
from ..vf50_stgr.dataset import canonical_face, coordinates
from .session import PROTOCOL

HERE=Path(__file__).resolve().parent


def render(seed,frames=120,width=256,height=192,family="expression"):
    rng=np.random.default_rng(seed)
    xy=canonical_face().astype(float)
    center=np.array([128.,105.]); xy-=center
    xy*=rng.uniform([.85,.9],[1.08,1.08])
    # Different anatomical proportions per synthetic identity, without landmark stamps.
    xy[:10,1]+=rng.uniform(-3,3); xy[30:,1]+=rng.uniform(-4,3)
    xy[14:30,0]*=rng.uniform(.9,1.05)
    pixel_scale=min(width/256,height/192)
    xx,yy=np.meshgrid(np.arange(width),np.arange(height))
    phases=rng.uniform(0,2*np.pi,6); frequencies=rng.uniform(.18,.7,(6,2))
    images=[]; truth=[]; visibility=[]; eligible=[]; events=[]
    for t in range(frames):
        p=xy.copy(); blink=(1-np.cos(t/9))/2
        for a,b in ((14,22),(22,30)):
            cy=p[a:b,1].mean(); p[a:b,1]=cy+(p[a:b,1]-cy)*(.08+.92*blink)
        mouth=1+.55*np.sin(t/13)
        for a,b in ((30,42),(42,50)):
            cy=p[a:b,1].mean(); p[a:b,1]=cy+(p[a:b,1]-cy)*mouth
        p[:5,1]+=2*np.sin(t/17); p[5:10,1]+=3*np.sin(t/15+.8)
        yaw=(.45 if family=="pose" else .08)*np.sin(t/43)
        pitch=.10*np.sin(t/29); roll=.055*np.sin(t/31)
        # A procedural convex 3D surface, not a fitted 3D human face.
        z=14*np.exp(-(p[:,0]/48)**2-(p[:,1]/60)**2); z[10:14]+=np.linspace(1,8,4)
        x=p[:,0]*np.cos(yaw)+z*np.sin(yaw)
        zz=-p[:,0]*np.sin(yaw)+z*np.cos(yaw)
        y=p[:,1]*np.cos(pitch)-zz*np.sin(pitch)
        perspective=400/(400+zz)
        q=np.column_stack((x*perspective,y*perspective))
        rot=np.array([[np.cos(roll),-np.sin(roll)],[np.sin(roll),np.cos(roll)]])
        motion=np.array([10*np.sin(t/33),4*np.sin(t/21)])
        if family=="pose":
            motion[0]+=22*np.sin(t/80)
        q=(q@rot.T+center+motion)*pixel_scale
        # Dense texture is tied to the face surface, not to semantic IDs.
        gx=(xx/pixel_scale-center[0]-motion[0]); gy=(yy/pixel_scale-center[1]-motion[1])
        tx=(gx*np.cos(roll)+gy*np.sin(roll))/max(.7,np.cos(yaw))
        ty=-gx*np.sin(roll)+gy*np.cos(roll)
        face=np.exp(-(tx/70)**4-(ty/83)**4)
        texture=sum(.018*np.sin(tx*f[0]+ty*f[1]+phase) for f,phase in zip(frequencies,phases))
        image=.13+face*(.33+texture+.03*np.cos(tx/15))
        for a,b in GROUPS:
            ids=list(range(a,b))
            pairs=list(zip(ids,ids[1:]))+([(b-1,a)] if a>=14 else [])
            for u,v in pairs:
                start,end=q[u],q[v]
                low=np.maximum(np.floor(np.minimum(start,end)-4).astype(int),[0,0])
                high=np.minimum(np.ceil(np.maximum(start,end)+4).astype(int),[width-1,height-1])
                lx,ly=low; hx,hy=high
                if hx<lx or hy<ly:
                    continue
                rx=xx[ly:hy+1,lx:hx+1]-start[0]; ry=yy[ly:hy+1,lx:hx+1]-start[1]
                d=end-start; projection=np.clip((rx*d[0]+ry*d[1])/max(float(d@d),1e-6),0,1)
                distance=(rx-projection*d[0])**2+(ry-projection*d[1])**2
                image[ly:hy+1,lx:hx+1]-=(.15 if a<10 else .10)*np.exp(-distance/1.4)
        vis=np.zeros(50,np.int64); ok=np.ones(50,bool); event="clean"
        active=frames//4<=t<frames//2
        if family in ("occlusion","full_loss") and active:
            ids=np.arange(5,10) if family=="occlusion" else np.arange(50)
            low=np.maximum(np.floor(q[ids].min(0)-10).astype(int),[0,0])
            high=np.minimum(np.ceil(q[ids].max(0)+10).astype(int),[width,height])
            lx,ly=low; hx,hy=high
            image[ly:hy,lx:hx]=.24
            vis[ids]=1; ok[ids]=False; event=family
        if family=="distractor" and active:
            # A deliberately similar face, to exercise distinct registration peaks.
            shifted=np.roll(image,int(65*pixel_scale),axis=1)
            image=np.minimum(image,shifted); event="duplicate_appearance"
        if family=="pose" and frames//2<=t<frames*3//4:
            for _ in range(2):
                pad=np.pad(image,1,mode="edge")
                image=sum(pad[j:j+height,k:k+width] for j in range(3) for k in range(3))/9
            image=image*.7+.05
        outside=(q[:,0]<0)|(q[:,0]>=width)|(q[:,1]<0)|(q[:,1]>=height)
        vis[outside]=2; ok[outside]=False; q[outside]=np.nan
        gray=np.round(np.clip(image+rng.normal(0,.0015,image.shape),0,1)*255).astype(np.uint8)
        rgba=np.empty((height,width,4),np.uint8); rgba[...,:3]=gray[...,None]; rgba[...,3]=255
        images.append(rgba); truth.append(q.astype(np.float32)); visibility.append(vis); eligible.append(ok); events.append(event)
    return np.array(images),np.array(truth),np.array(visibility),np.array(eligible),events


def register(output):
    output=Path(output); output.mkdir(parents=True,exist_ok=False)
    write_json(output/"registration.json",{"protocol":PROTOCOL,"protocol_hash":canonical_hash(PROTOCOL),
        "generator_sha256":digest(__file__),"topology_sha256":topology()[2],"locked_generated":False})
    return output


def generate(output,split):
    output=Path(output); registration=json.loads((output/"registration.json").read_text())
    if registration["protocol_hash"]!=canonical_hash(PROTOCOL) or registration["generator_sha256"]!=digest(__file__):
        raise ValueError("Registration changed")
    if split=="locked" and not (output/"freeze.json").exists():
        raise PermissionError("V2 holdout is generated only after freeze")
    start=time.monotonic(); sequences=[]
    splits=list(PROTOCOL["splits"]); count=PROTOCOL["splits"][split]
    for i in range(count):
        if time.monotonic()-start>PROTOCOL["budgets"]["generation_seconds"]:
            raise TimeoutError("Generation budget exhausted")
        sequence=f"v2-{split}-{i:02d}"; folder=output/sequence; folder.mkdir(exist_ok=False)
        seed=PROTOCOL["seed"]+splits.index(split)*100000+i*101
        lengths=PROTOCOL["frames"][split]; frames=lengths[i%len(lengths)]
        width,height=PROTOCOL["sizes"][i%len(PROTOCOL["sizes"])]
        family=PROTOCOL["families"][i%len(PROTOCOL["families"])]
        images,gt,vis,eligible,events=render(seed,frames,width,height,family)
        pixels=folder/"frames.rgba"; pixels.write_bytes(images.tobytes())
        write_json(folder/"request.json",{"schema":"vf50-stgr-synthetic-input-v1","sequenceId":sequence,
            "width":width,"height":height,"frames":frames,"rgbaPath":str(pixels.resolve()),"anchor":gt[0].tolist(),"groups":GROUPS})
        # Exact existing StepTracker: no implementation substitution or random loss masks.
        subprocess.run(["node",str(HERE.parent/"vf50_stgr/track_fixture.mjs"),str((folder/"request.json").resolve()),
            str((folder/"tracking.json").resolve())],cwd=ROOT,check=True,timeout=600)
        tracked=json.loads((folder/"tracking.json").read_text())
        normalizer=np.linalg.norm((gt[:,14]+gt[:,18]-gt[:,22]-gt[:,26])/2,axis=-1)
        normalizer[~(vis[:,[14,18,22,26]]==0).all(-1)]=np.nan
        np.savez_compressed(folder/"sequence.npz",m2=coordinates(tracked["methods"]["m2"]),
            m1=coordinates(tracked["methods"]["m1"]),m0=np.repeat(gt[:1],frames,axis=0),
            gt=gt,visibility=vis,eligible=eligible,normalizer=normalizer)
        info={"id":sequence,"seed":seed,"family":family,"frames":frames,"width":width,"height":height,
              "sha256":digest(folder/"sequence.npz"),"pixels_sha256":digest(pixels),"seed_hash":tracked["seedHash"],
              "configs":tracked["configs"],"m2_ms":tracked["timings"]["m2"],"m1_ms":tracked["timings"]["m1"]}
        write_json(folder/"info.json",info); sequences.append(info)
        print(f"{sequence} {family} {frames} frames generated in {time.monotonic()-start:.1f}s",flush=True)
    write_json(output/(split+".json"),{"registration_sha256":digest(output/"registration.json"),"sequences":sequences})


def load(output,split,*,allow_locked=False):
    if split=="locked" and not allow_locked:
        raise PermissionError("Locked V2 requires frozen one-time evaluation")
    output=Path(output); manifest=json.loads((output/(split+".json")).read_text())
    if manifest["registration_sha256"]!=digest(output/"registration.json"):
        raise ValueError("Registration checksum mismatch")
    for info in manifest["sequences"]:
        folder=output/info["id"]
        if not folder.resolve().is_relative_to(output.resolve()) or digest(folder/"sequence.npz")!=info["sha256"] or digest(folder/"frames.rgba")!=info["pixels_sha256"]:
            raise ValueError("Dataset path/checksum mismatch")
        with np.load(folder/"sequence.npz",allow_pickle=False) as data:
            arrays={k:data[k] for k in data.files}
        pixels=np.memmap(folder/"frames.rgba",dtype=np.uint8,mode="r",shape=(info["frames"],info["height"],info["width"],4))
        yield info,arrays,pixels
