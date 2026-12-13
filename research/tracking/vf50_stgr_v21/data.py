"""New split identities; old renderer/real StepTracker reused, no old holdout read."""
import json
from pathlib import Path
import subprocess
import time
import numpy as np

from ..vf50_stgr.common import ROOT, GROUPS, digest, write_json, canonical_hash, topology
from ..vf50_stgr.dataset import coordinates
from ..vf50_stgr_v2.dataset import render

HERE=Path(__file__).resolve().parent
CONFIG=json.loads((HERE/"protocol.json").read_text())


def register(root):
    root=Path(root);root.mkdir(parents=True,exist_ok=False)
    write_json(root/"registration.json",{"protocol":CONFIG,"config_hash":canonical_hash(CONFIG),
        "generator_sha256":digest(__file__),"renderer_sha256":digest(HERE.parent/"vf50_stgr_v2/dataset.py"),
        "topology_sha256":topology()[2],"locked_generated":False,"synthetic_only":True})


def generate(root,split):
    root=Path(root);registered=json.loads((root/"registration.json").read_text())
    if registered["generator_sha256"]!=digest(__file__) or registered["config_hash"]!=canonical_hash(CONFIG):
        raise ValueError("Registered generator/config changed")
    if split=="locked" and not (root/"risk-qualified-freeze.json").exists():
        raise PermissionError("Useful dev AND closed-loop calibration gates required before holdout generation")
    started=time.monotonic();rows=[]
    for i in range(CONFIG["splits"][split]):
        if time.monotonic()-started>CONFIG["budgets"]["generation_seconds"]: raise TimeoutError("Generation budget")
        seed=CONFIG["seed"]+list(CONFIG["splits"]).index(split)*100000+i*103
        family=CONFIG["families"][i%6];frames=CONFIG["lengths"][split][i]
        sequence=f"v21-{split}-{i:02d}";folder=root/sequence;folder.mkdir(exist_ok=False)
        images,gt,vis,eligible,_=render(seed,frames,256,192,"pose" if family=="reentry" else family)
        if family=="reentry":
            # Whole-face disappearance then return, generated in pixels. Tracking
            # observations still come from the actual absorbing production M2.
            for t in range(frames//3,frames//2):
                images[t,:,:,:3]=31;vis[t]=2;eligible[t]=False;gt[t]=np.nan
        pixels=folder/"frames.rgba";pixels.write_bytes(images.tobytes())
        write_json(folder/"request.json",{"schema":"vf50-stgr-synthetic-input-v1","sequenceId":sequence,
            "width":256,"height":192,"frames":frames,"rgbaPath":str(pixels.resolve()),"anchor":gt[0].tolist(),"groups":GROUPS})
        subprocess.run(["node",str(HERE.parent/"vf50_stgr/track_fixture.mjs"),str((folder/"request.json").resolve()),
            str((folder/"tracking.json").resolve())],cwd=ROOT,check=True,timeout=600)
        tracked=json.loads((folder/"tracking.json").read_text())
        norm=np.linalg.norm((gt[:,14]+gt[:,18]-gt[:,22]-gt[:,26])/2,axis=-1)
        norm[~(vis[:,[14,18,22,26]]==0).all(-1)]=np.nan
        np.savez_compressed(folder/"targets.npz",gt=gt,visibility=vis,eligible=eligible,normalizer=norm,
            m2=coordinates(tracked["methods"]["m2"]),m1=coordinates(tracked["methods"]["m1"]),m0=np.repeat(gt[:1],frames,axis=0))
        info={"id":sequence,"seed":seed,"family":family,"frames":frames,"width":256,"height":192,
            "seed_hash":tracked["seedHash"],"pixels_sha256":digest(pixels),"targets_sha256":digest(folder/"targets.npz"),
            "tracker_configs":tracked["configs"],"m2_ms":tracked["timings"]["m2"]}
        write_json(folder/"info.json",info);rows.append(info)
        print(f"generated {sequence} {family} frames={frames} t={time.monotonic()-started:.1f}s",flush=True)
    write_json(root/(split+".json"),{"registration_sha256":digest(root/"registration.json"),"sequences":rows})


def load(root,split):
    if split=="locked": raise PermissionError("Dedicated evaluator required")
    root=Path(root);spec=json.loads((root/(split+".json")).read_text())
    if spec["registration_sha256"]!=digest(root/"registration.json"): raise ValueError("Registration hash mismatch")
    for info in spec["sequences"]:
        folder=(root/info["id"]).resolve()
        if not folder.is_relative_to(root.resolve()) or digest(folder/"frames.rgba")!=info["pixels_sha256"] or digest(folder/"targets.npz")!=info["targets_sha256"]:
            raise ValueError("Path/hash mismatch")
        with np.load(folder/"targets.npz",allow_pickle=False) as arrays: data={k:arrays[k] for k in arrays.files}
        images=np.memmap(folder/"frames.rgba",mode="r",dtype=np.uint8,shape=(info["frames"],192,256,4))
        yield info,data,images
