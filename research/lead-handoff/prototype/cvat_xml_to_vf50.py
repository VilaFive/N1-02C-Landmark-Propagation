"""PROTOTYPE: CVAT for images 1.1 XML (VF50-BP1 skeletons) -> strict normalized vf50 JSON (stdlib only).

    python cvat_xml_to_vf50.py annotations.xml --mapping mapping.csv --sequence S01 \
        --review-status reviewed|pending_review --out seed_or_gold.json [--object-id driver]

Fail-closed rules (no silent repair):
  * exactly one skeleton per BP1 label per image (driver only); a <track> anywhere -> error (BP1 uses Shape);
  * point labels must be the 50 integer names "0".."49" under the right skeleton;
  * outside=1 (point or parent skeleton) -> x,y null + "outside"; occluded=1 -> "occluded"; else "visible";
  * image basename must exist in mapping.csv for --sequence; frame_index = ORIGINAL frame from the mapping;
  * width/height must match the mapping row;
  * BP1 side check on near-frontal images: driver-left (14,18) must lie on image right of driver-right (22,26),
    else error "possible V1/mirror orientation" (catches the old SVG direction).
Images with no skeleton are skipped and listed (a gold/seed image must not be silently empty).
review_status is copied to every object; pending_review is never accepted as a seed by run_offline.mjs.
"""
from __future__ import annotations

import argparse
import csv
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

GROUPS = {"longmaytrai": range(0, 5), "longmayphai": range(5, 10), "songmui": range(10, 14), "mattrai": range(14, 22),
          "matphai": range(22, 30), "moingoai": range(30, 42), "moitrong": range(42, 50)}


def convert(xml_path, mapping_path, sequence, review_status, object_id="driver"):
    rows = {r["filename"]: r for r in csv.DictReader(open(mapping_path, encoding="utf-8-sig", newline="")) if r["sequence_id"] == sequence}
    root = ET.parse(xml_path).getroot()
    if root.findall(".//track"):
        raise ValueError("XML contains <track>; BP1 seed/gold must be Shape")
    out, empty = [], []
    for img in root.findall("image"):
        name = Path(img.get("name")).name
        skels = img.findall("skeleton")
        if not skels:
            empty.append(name)
            continue
        if name not in rows:
            raise ValueError(f"{name}: not in mapping.csv for sequence {sequence}")
        row = rows[name]
        w, h = int(img.get("width")), int(img.get("height"))
        if (w, h) != (int(row["width"]), int(row["height"])):
            raise ValueError(f"{name}: size {w}x{h} differs from mapping")
        labels = [s.get("label") for s in skels]
        if sorted(labels) != sorted(GROUPS) or len(labels) != 7:
            raise ValueError(f"{name}: expected exactly one of each BP1 skeleton, got {sorted(labels)}")
        pts = [None] * 50
        for s in skels:
            parent_out = s.get("outside") == "1"
            for p in s.findall("points"):
                lab = p.get("label")
                if not lab.isdigit() or int(lab) not in GROUPS[s.get("label")]:
                    raise ValueError(f"{name}: point label {lab!r} not valid under {s.get('label')}")
                i = int(lab)
                if pts[i] is not None:
                    raise ValueError(f"{name}: duplicate point {i}")
                if parent_out or p.get("outside") == "1":
                    pts[i] = {"x": None, "y": None, "visibility": "outside"}
                    continue
                x, y = (float(v) for v in p.get("points").split(","))
                if not (0 <= x <= w and 0 <= y <= h):
                    raise ValueError(f"{name}: point {i} outside image ({x},{y})")
                pts[i] = {"x": x, "y": y, "visibility": "occluded" if p.get("occluded") == "1" else "visible"}
        missing = [i for i, p in enumerate(pts) if p is None]
        if missing:
            raise ValueError(f"{name}: missing semantic IDs {missing}")
        seen = all(pts[i]["x"] is not None for i in (14, 18, 22, 26))
        if seen and (pts[14]["x"] + pts[18]["x"]) / 2 <= (pts[22]["x"] + pts[26]["x"]) / 2:
            raise ValueError(f"{name}: driver-left eye is not on image right -> possible V1/mirror orientation, review before use")
        out.append({"schema": "vf50", "sequence_id": sequence, "frame_index": int(row["original_frame"]), "image_id": name,
                    "object_id": object_id, "width": w, "height": h, "points": pts,
                    "review_status": review_status, "guideline": "VF50-BP1"})
    return sorted(out, key=lambda o: o["frame_index"]), empty


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("xml"); ap.add_argument("--mapping", required=True); ap.add_argument("--sequence", required=True)
    ap.add_argument("--review-status", required=True, choices=["reviewed", "pending_review"])
    ap.add_argument("--object-id", default="driver"); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    objs, empty = convert(a.xml, a.mapping, a.sequence, a.review_status, a.object_id)
    with open(a.out, "x", encoding="utf-8") as f:
        json.dump(objs, f, indent=1)
    print(f"wrote {len(objs)} objects ({a.review_status}); images without skeletons: {empty}", file=sys.stderr)


if __name__ == "__main__":
    main()
