"""Prepare the first VF50-BP1 gold/QC batches on authorized local CVAT only."""
import argparse
import csv
import getpass
import hashlib
import json
import math
import os
import struct
import time
from contextlib import ExitStack
from pathlib import Path

BASE = "http://localhost:8080"
VERSION = "VF50-BP1"
GROUPS = [
    ("longmaytrai", 0, 5, False), ("longmayphai", 5, 5, False),
    ("songmui", 10, 4, False), ("mattrai", 14, 8, True),
    ("matphai", 22, 8, True), ("moingoai", 30, 12, True),
    ("moitrong", 42, 8, True),
]
EXPECTED = {
    "geometry": {"S01": [3930, 3960], "S02": [720, 750]},
    "hardcases": {"S01": [3990, 4019], "S02": [780, 809]},
    "benchmark": {"S01": [3930, 3960, 3990, 4019], "S02": [720, 750, 780, 809]},
}

def taxonomy():
    labels = []
    for name, start, count, closed in GROUPS:
        if name == "songmui":
            xy = [(50, 10 + 80*i/(count-1)) for i in range(count)]
        elif closed:
            xy = [(50+35*math.cos(2*math.pi*i/count),
                   50-20*math.sin(2*math.pi*i/count)) for i in range(count)]
        else:
            xy = [(90-80*i/(count-1), 50-10*math.sin(math.pi*i/(count-1))) for i in range(count)]
        svg = []
        for i in range(count if closed else count-1):
            j = (i+1)%count
            x,y = xy[i]
            xx,yy = xy[j]
            svg.append(f'<line x1="{x}" y1="{y}" x2="{xx}" y2="{yy}" stroke="black" data-type="edge" data-node-from="{i+1}" data-node-to="{j+1}"/>')
        for i,(x,y) in enumerate(xy):
            svg.append(f'<circle r="1" cx="{x}" cy="{y}" stroke="black" fill="white" data-type="element node" data-node-id="{i+1}" data-element-id="{i+1}" data-label-name="{start+i}"/>')
        labels.append({"name":name,"type":"skeleton","attributes":[],
                       "sublabels":[{"name":str(start+i),"type":"points","attributes":[]} for i in range(count)],
                       "svg":"".join(svg)})
    return labels

def inspect_batch(batch, role):
    batch = Path(batch).resolve()
    with (batch/"mapping.csv").open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    if len(rows) != sum(map(len, EXPECTED[role].values())):
        raise ValueError("Sai số ảnh theo batch đầu; không tự mở rộng phạm vi.")
    plans = []
    for sid, originals in EXPECTED[role].items():
        group = sorted((r for r in rows if r["sequence_id"] == sid), key=lambda r: int(r["cvat_frame_index"]))
        if [int(r["original_frame"]) for r in group] != originals or [int(r["cvat_frame_index"]) for r in group] != list(range(len(originals))):
            raise ValueError("Sai mapping "+sid)
        files = []
        for r in group:
            filename = r["filename"]
            if Path(filename).name != filename or not filename.lower().endswith(".png"):
                raise ValueError("Tên ảnh không hợp lệ")
            p = (batch/"input"/sid/filename).resolve()
            if not p.is_relative_to(batch/"input"/sid):
                raise ValueError("Ảnh ngoài batch")
            b = p.read_bytes()
            if b[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" or struct.unpack(">II", b[16:24]) != (1280,720):
                raise ValueError("Sai PNG/kích thước: "+filename)
            if (int(r["width"]),int(r["height"])) != (1280,720) or hashlib.sha256(b).hexdigest() != r["png_sha256"].lower():
                raise ValueError("Sai hash/kích thước: "+filename)
            files.append(p)
        if len(set(files)) != len(files) or files != sorted(files, key=lambda p:p.name):
            raise ValueError("Sai thứ tự hoặc trùng ảnh")
        plans.append((sid, files))
    return plans

def request(s, method, path, **kw):
    r = s.request(method, BASE+path, timeout=kw.pop("timeout",30), allow_redirects=False, **kw)
    if not 200 <= r.status_code < 300:
        raise RuntimeError(f"CVAT {method} {path}: HTTP {r.status_code}")
    return r

def create(s, name, files):
    # Refuse duplicate names (search all matching pages before mutation).
    page = 1
    while True:
        result = request(s,"GET","/api/tasks",params={"search":name,"page":page}).json()
        if any(t["name"] == name for t in result["results"]):
            raise RuntimeError("Task đã tồn tại; kiểm thủ công, không tạo lại: "+name)
        if not result.get("next"):
            break
        page += 1
    task = request(s,"POST","/api/tasks",json={"name":name,"labels":taxonomy(),"segment_size":500}).json()
    tid = task["id"]
    print(f"Task {tid} đã tạo; nếu lỗi, giữ nguyên và báo Lead.", flush=True)
    with ExitStack() as stack:
        multipart = [(f"client_files[{i}]",(p.name,stack.enter_context(p.open("rb")),"image/png")) for i,p in enumerate(files)]
        request(s,"POST",f"/api/tasks/{tid}/data",files=multipart,
                data={"image_quality":100,"sorting_method":"lexicographical","use_zip_chunks":"true"},timeout=180)
    for _ in range(90):
        jobs = request(s,"GET","/api/jobs",params={"task_id":tid}).json()["results"]
        if jobs:
            meta = request(s,"GET",f"/api/tasks/{tid}/data/meta").json()
            frames = meta["frames"]
            if [(f["name"],f["width"],f["height"]) for f in frames] != [(p.name,1280,720) for p in files]:
                raise RuntimeError("Mapping sau upload không khớp; không gán task này.")
            if len(jobs)!=1:
                raise RuntimeError("Số job không đúng; kiểm thủ công.")
            # Read back label names/types/point IDs and verify template orientation in CVAT UI.
            got = request(s,"GET","/api/labels",params={"task_id":tid,"page_size":100}).json()["results"]
            top = [l for l in got if l["name"] in {g[0] for g in GROUPS}]
            expected = {g[0]:{str(i) for i in range(g[1],g[1]+g[2])} for g in GROUPS}
            if len(top)!=7 or any(l["type"]!="skeleton" or {str(c["name"]) for c in l.get("sublabels",[])}!=expected[l["name"]] for l in top):
                raise RuntimeError("Taxonomy readback không khớp; kiểm thủ công.")
            return {"task_id":tid,"job_id":jobs[0]["id"],"url":f"{BASE}/tasks/{tid}/jobs/{jobs[0]['id']}","frames":len(files),"version":VERSION}
        time.sleep(1)
    raise RuntimeError("Chưa có job; kiểm CVAT, không tự retry tạo task.")

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--batch",required=True,type=Path)
    p.add_argument("--role",required=True,choices=EXPECTED)
    p.add_argument("--apply",action="store_true",help="Tạo task local sau khi người dùng cấp quyền")
    a=p.parse_args()
    plans=inspect_batch(a.batch,a.role)
    for sid,files in plans:
        print(sid,VERSION,[p.name for p in files])
    if not a.apply:
        print("Dry-run OK; không tạo task.")
        return
    import requests
    token=os.environ.get("CVAT_LOCAL_TOKEN") or getpass.getpass("CVAT local token: ")
    if not token.strip():
        raise SystemExit("Thiếu token local")
    with requests.Session() as s:
        s.trust_env=False
        s.headers["Authorization"]="Token "+token.strip()
        request(s,"GET","/api/users/self")
        about=request(s,"GET","/api/server/about").json()
        if about.get("version")!="2.83.0":
            raise RuntimeError("Chưa kiểm chứng phiên bản CVAT "+str(about.get("version")))
        for sid,files in plans:
            name=f"VilaFive {VERSION} {a.role} {sid}"
            print(json.dumps(create(s,name,files),ensure_ascii=False),flush=True)

if __name__=="__main__":
    main()
