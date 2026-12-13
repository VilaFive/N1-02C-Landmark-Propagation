"""Rendered synthetic videos -> real M0/M1/M2 -> causal features and separate targets."""
from __future__ import annotations

import json
from pathlib import Path
import subprocess
import time

import numpy as np

from .common import HERE, ROOT, GROUPS, VERSION, canonical_hash, digest, topology, write_json
from .features import FeatureExtractor, FEATURES

FAMILIES = ("translation", "rotation_scale", "nonrigid", "reversal", "low_texture",
            "illumination", "blur", "occlusion", "repeated_texture", "bounds")


def canonical_face():
    p = np.zeros((50, 2), np.float32)
    p[:5] = np.column_stack((np.linspace(183, 144, 5), [73, 69, 68, 69, 73]))
    p[5:10] = np.column_stack((np.linspace(112, 73, 5), [73, 69, 68, 69, 73]))
    p[10:14] = [[128, 82], [128, 94], [128, 106], [128, 118]]
    for start, count, cx, cy, rx, ry in ((14,8,163,91,19,7), (22,8,93,91,19,7),
                                          (30,12,128,143,28,11), (42,8,128,143,19,5)):
        angle = np.arange(count)*2*np.pi/count
        p[start:start+count] = np.column_stack((cx+rx*np.cos(angle), cy-ry*np.sin(angle)))
    return p


def render_sequence(seed, frames=32, width=256, height=192, family="occlusion"):
    rng = np.random.default_rng(seed)
    anchor = canonical_face()+rng.normal(0, .65, (50, 2))
    anchor = anchor.astype(np.float32)
    yy, xx = np.mgrid[:height, :width]
    phase = rng.uniform(0, 2*np.pi, 50)
    patch_xy = np.mgrid[-7:8, -7:8].astype(float)
    py, px = patch_xy
    signatures = [np.exp(-(px*px+py*py)/22)*(.19*np.sin(px*(.8+i%3*.2)+phase[i]) +
                  .18*np.cos(py*(.7+i%4*.15)-phase[i])+.12*np.sin((px+py)*1.3)) for i in range(50)]
    images, gt, states, eligible, events = [], [], [], [], []
    direction = rng.choice([-1, 1])
    for t in range(frames):
        theta = (.15 if family == "rotation_scale" else .035)*np.sin(t/8)
        scale = 1+(.10 if family == "rotation_scale" else .025)*np.sin(t/9)
        rot = np.array([[np.cos(theta), -np.sin(theta)], [np.sin(theta), np.cos(theta)]])*scale
        dx = direction*(.7*t if family != "reversal" else .9*(t if t<frames/2 else frames-t))
        if family == "bounds":
            dx = 3.5*t
        dy = 2*np.sin(t/5)
        coords = (anchor-[128, 105])@rot.T+[128+dx, 105+dy]
        if family in ("nonrigid", "occlusion", "repeated_texture"):
            coords[30:50,1] += np.sin(np.arange(20)*np.pi/10)*4*np.sin(t/4)
            coords[14:30,1] += np.sin(np.arange(16)*np.pi/4)*2*np.sin(t/3)
        # A face-shaped background with stable low frequency texture; marker appearance moves with anatomy.
        gx, gy = xx-(128+dx), yy-(105+dy)
        face = np.exp(-(gx/77)**4-(gy/82)**4)
        image = .12 + face*(.28+.025*np.sin(gx/9)+.018*np.cos(gy/7))
        for i, (x,y) in enumerate(coords):
            ix, iy = int(round(x)), int(round(y))
            if 7 <= ix < width-8 and 7 <= iy < height-8:
                # Subpixel shift of signature coordinates avoids integer-only motion targets.
                sx, sy = px-(x-ix), py-(y-iy)
                patch = np.exp(-(sx*sx+sy*sy)/22)*(.19*np.sin(sx*(.8+i%3*.2)+phase[i]) +
                        .18*np.cos(sy*(.7+i%4*.15)-phase[i])+.12*np.sin((sx+sy)*1.3))
                image[iy-7:iy+8,ix-7:ix+8] += patch
        visibility = np.zeros(50, np.int64)
        ok = np.ones(50, bool)
        affected = np.zeros(50, bool)
        event = "clean"
        active = frames//4 <= t < 3*frames//5
        if family in ("low_texture", "occlusion") and active:
            region = np.arange(5,10) if seed%2 else np.arange(14,30)
            x0,y0 = np.floor(coords[region].min(0)-9).astype(int)
            x1,y1 = np.ceil(coords[region].max(0)+9).astype(int)
            image[max(0,y0):min(height,y1), max(0,x0):min(width,x1)] = .35
            affected[region] = True
            event = family
            if family == "occlusion":
                visibility[region], ok[region] = 1, False
        if family == "repeated_texture" and active:
            # Duplicate local pixels into a nearby competing location: real repeated image evidence.
            for i in range(5,10):
                x,y = np.round(coords[i]).astype(int)
                if 8 <= x < width-16 and 8 <= y < height-8:
                    image[y-5:y+6, x+3:x+14] = image[y-5:y+6,x-5:x+6].copy()
            affected[5:10], ok[5:10], event = True, False, family
        if family == "illumination":
            image = image*(.45 if active else 1)+(.07 if active else 0)
            event = "low_light" if active else "clean"
        if family == "blur" and active:
            for _ in range(2):
                padded = np.pad(image, 1, mode="edge")
                image = sum(padded[a:a+height,b:b+width] for a in range(3) for b in range(3))/9
            image = sum(np.roll(image,k,axis=1) for k in (-2,-1,0,1,2))/5
            event = "gaussian_and_motion_blur"
        outside = (coords[:,0] < 0) | (coords[:,0] >= width) | (coords[:,1] < 0) | (coords[:,1] >= height)
        visibility[outside], ok[outside] = 2, False
        noise = rng.normal(0,.004, image.shape)
        image = np.clip(image+noise,0,1)
        gray = np.round(image*255).astype(np.uint8)
        rgba = np.empty((height,width,4),np.uint8)
        rgba[...,:3] = gray[...,None]
        rgba[...,3] = 255
        images.append(rgba)
        coords[outside] = np.nan
        gt.append(coords.astype(np.float32)); states.append(visibility); eligible.append(ok)
        events.append({"frame":t,"event":event,"affected_ids":np.flatnonzero(affected).tolist()})
    # The first frame is always the explicit, clean synthetic seed.
    return np.array(images), np.array(gt), np.array(states), np.array(eligible), events


def coordinates(rows):
    return np.asarray([[p if p is not None else [np.nan,np.nan] for p in row] for row in rows],np.float32)


def generate(output, counts=(20,10,10,10), frames=24, seed=461213):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=False)
    spec = {"schema":"vf50-stgr-dataset-v1", "version":VERSION, "seed":seed, "frames":frames,
            "counts":dict(zip(("train","dev","calibration","locked"), counts)), "features":list(FEATURES),
            "topology_sha256":topology()[2], "families":list(FAMILIES), "synthetic_only":True,
            "generator_source_sha256":digest(__file__), "feature_source_sha256":digest(HERE/"features.py"),
            "geometry_source_sha256":digest(HERE/"geometry.py"), "sequences":[]}
    started = time.monotonic()
    for split_index, (split,count) in enumerate(spec["counts"].items()):
        for i in range(count):
            if time.monotonic()-started > 1200:
                raise TimeoutError("Generation budget 1200 seconds exhausted; partial artifacts preserved")
            identity_seed = seed+split_index*1_000_000+i*1009
            family = FAMILIES[i%len(FAMILIES)]
            # Every split covers all event families by combining 10 identities per split when count >=10.
            sequence_id = f"syn-{split}-{i:03d}"
            folder = output/sequence_id
            folder.mkdir()
            images, gt, vis, eligible, events = render_sequence(identity_seed, frames, family=family)
            pixel_path = folder/"frames.rgba"
            pixel_path.write_bytes(images.tobytes())
            request = {"schema":"vf50-stgr-synthetic-input-v1", "sequenceId":sequence_id,
                       "width":images.shape[2],"height":images.shape[1],"frames":frames,
                       "rgbaPath":str(pixel_path),"anchor":gt[0].tolist(),"groups":GROUPS}
            write_json(folder/"request.json",request)
            result_path = folder/"tracking.json"
            subprocess.run(["node",str(HERE/"track_fixture.mjs"),str(folder/"request.json"),str(result_path)],
                           cwd=ROOT, check=True, timeout=180)
            result = json.loads(result_path.read_text(encoding="utf-8"))
            m2, m1 = coordinates(result["methods"]["m2"]), coordinates(result["methods"]["m1"])
            legacy = coordinates(result["legacy"])
            extractor = FeatureExtractor()
            feature_rows=[]
            for t in range(frames):
                feature_rows.append(extractor.step(gray=images[t,:,:,0]/255.,anchor_gray=images[0,:,:,0]/255.,
                    anchor=gt[0],observed=m2[t],diagnostics=result["diagnostics"][t],
                    identity=(sequence_id,"synthetic-driver",1,result["seedHash"],"synthetic-r1"), frame_index=t,
                    seed_visibility=vis[0]))
            normalizer = np.linalg.norm((gt[:,14]+gt[:,18]-gt[:,22]-gt[:,26])/2,axis=-1)
            normalizer[~(vis[:,[14,18,22,26]]==0).all(-1)] = np.nan
            arrays = {"x":np.stack([r["features"] for r in feature_rows]),
                      "base":np.stack([r["base"] for r in feature_rows]),
                      "evidence":np.stack([r["evidence"] for r in feature_rows]),
                      "scale":np.array([r["scale"] or np.nan for r in feature_rows],np.float32),
                      "m2":m2,"m1":m1,"m0":np.repeat(gt[:1],frames,axis=0),"legacy":legacy,
                      "gt":gt,"visibility":vis,"eligible":eligible,"normalizer":normalizer}
            np.savez_compressed(folder/"sequence.npz",**arrays)
            write_json(folder/"events.json",events)
            spec["sequences"].append({"id":sequence_id,"split":split,"identity_seed":identity_seed,
                "family":family,"path":f"{sequence_id}/sequence.npz","sha256":digest(folder/"sequence.npz"),
                "pixels_sha256":digest(pixel_path),"events_sha256":digest(folder/"events.json"),
                "tracker_configs":result["configs"],"tracking_ms":{k:sum(v) for k,v in result["timings"].items()}})
            # Progress contains no real/private data; it does not expose locked target metrics.
            print(f"generated {sequence_id} family={family} elapsed={time.monotonic()-started:.1f}s",flush=True)
    spec["generation_seconds"] = time.monotonic()-started
    write_json(output/"manifest.json",spec)
    return output/"manifest.json"


def load_split(manifest, split, *, allow_locked=False):
    if split == "locked" and not allow_locked:
        raise PermissionError("Locked split requires the frozen evaluation path")
    manifest = Path(manifest)
    spec = json.loads(manifest.read_text(encoding="utf-8"))
    ids = [s["identity_seed"] for s in spec["sequences"]]
    if len(ids) != len(set(ids)):
        raise ValueError("Identity leakage across splits")
    rows=[]
    for item in spec["sequences"]:
        if item["split"] != split:
            continue
        path=(manifest.parent/item["path"]).resolve()
        if not path.is_relative_to(manifest.parent.resolve()) or digest(path)!=item["sha256"]:
            raise ValueError("Dataset hash/path mismatch")
        with np.load(path,allow_pickle=False) as data:
            rows.append((item,{k:data[k] for k in data.files}))
    if not rows:
        raise ValueError(f"Empty split: {split}")
    return rows
