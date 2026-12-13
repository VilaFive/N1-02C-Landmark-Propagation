"""Auxiliary masking/corruption on observations, with reconstruction targets kept separate."""
import numpy as np

from .common import GROUPS

MODES=("single","semantic_group","contiguous_time","structured_occlusion","coordinate_noise","neighbor_outlier")


def corrupt_observations(observed,seed,mode):
    if mode not in MODES:raise ValueError("Unknown corruption mode")
    result=np.asarray(observed).copy();rng=np.random.default_rng(seed)
    t,n,_=result.shape
    if n!=50 or t<2:raise ValueError("Expected a VF50 sequence")
    if mode=="single":
        for frame in range(1,t):result[frame,int(rng.integers(50))]=np.nan
    elif mode=="semantic_group":
        a,b=GROUPS[int(rng.integers(len(GROUPS)))];result[1:,a:b]=np.nan
    elif mode=="contiguous_time":
        start=int(rng.integers(1,max(2,t//2)));ids=rng.choice(50,8,replace=False)
        result[start:min(t,start+max(2,t//3)),ids]=np.nan
    elif mode=="structured_occlusion":
        # Anatomical mask from past/observed positions; target coordinates are never arguments.
        result[1:,14:30]=np.nan
    elif mode=="coordinate_noise":
        result[1:]+=rng.normal(0,.6,result[1:].shape)
    else:
        result[1:,6:9]+=rng.normal(0,6,result[1:,6:9].shape)
    # Invalid corrupted observations become unavailable, not clamped measurements.
    bad=(result[...,0]<0)|(result[...,0]>=256)|(result[...,1]<0)|(result[...,1]>=192)
    result[bad]=np.nan
    return result


def make_auxiliary_dataset(manifest,output):
    """Train-only variants, preserving dev/calibration/locked bytes and identity split."""
    import json
    from pathlib import Path
    import shutil
    from .common import digest,write_json
    from .features import FeatureExtractor
    manifest=Path(manifest).resolve();output=Path(output).resolve()
    spec=json.loads(manifest.read_text())
    output.mkdir(parents=True,exist_ok=False)
    spec.update(parent_manifest_sha256=digest(manifest),augmentation="train-only masked reconstruction variants; M2 original stored separately")
    for index,item in enumerate(spec["sequences"]):
        path=manifest.parent/item["path"];dest=output/item["path"];dest.parent.mkdir()
        if item["split"]!="train":
            shutil.copyfile(path,dest)
            continue
        with np.load(path,allow_pickle=False) as f:arrays={k:f[k] for k in f.files}
        original=arrays["m2"].copy();mode=MODES[index%len(MODES)]
        observed=corrupt_observations(original,item["identity_seed"]+37,mode)
        frames=len(observed)
        pixels=np.fromfile(path.parent/"frames.rgba",np.uint8).reshape(frames,192,256,4)
        # Only the explicit synthetic seed is read as an input anchor.
        extractor=FeatureExtractor();rows=[]
        for t in range(frames):
            rows.append(extractor.step(gray=pixels[t,:,:,0]/255,anchor_gray=pixels[0,:,:,0]/255,
                anchor=original[0],observed=observed[t],diagnostics=None,
                identity=(item["id"],"synthetic-driver",1,"auxiliary-seed","r1"),frame_index=t,
                seed_visibility=arrays["visibility"][0]))
        arrays.update(x=np.stack([r["features"] for r in rows]),base=np.stack([r["base"] for r in rows]),
                      evidence=np.stack([r["evidence"] for r in rows]),m2=observed,original_m2=original)
        np.savez_compressed(dest,**arrays)
        item.update(sha256=digest(dest),auxiliary_mode=mode)
        print(f"auxiliary {item['id']} {mode}",flush=True)
    write_json(output/"manifest.json",spec)
    return output/"manifest.json"
