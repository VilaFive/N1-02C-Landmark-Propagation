"""Run the VF50-BP1 geometry checks on a local CVAT for images 1.1 XML (seed/gold review aid).

    python check_cvat_xml.py <annotations.xml> [--reference-image NAME] [--json out.json]

Single-frame mode (default): BP1 completeness + structural rules for every image.
Pair mode (--reference-image): additionally validates every other image against the
named image with the similarity-based validator (seed -> later frame).

Read only: the XML is never modified. Real labels stay local; do not commit reports
that contain coordinates of real data.
"""
from __future__ import annotations

import argparse
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from vf50_geometry import GROUPS, Landmark, structural_check, validate


def read_cvat_images(path: Path) -> dict[str, dict]:
    root = ET.parse(path).getroot()
    out = {}
    for img in root.findall("image"):
        lms, extra = [], []
        names = [sk.get("label") for sk in img.findall("skeleton")]
        for sk in img.findall("skeleton"):
            for p in sk.findall("points"):
                x, y = (float(v) for v in p.get("points").split(","))
                state = "outside" if p.get("outside") == "1" else "occluded" if p.get("occluded") == "1" else "visible"
                lms.append(Landmark(int(p.get("label")), None if state == "outside" else x,
                                    None if state == "outside" else y, state))
        dup = sorted({n for n in names if names.count(n) > 1})
        missing = sorted(set(GROUPS) - set(names))
        if dup:
            extra.append({"severity": "error", "code": "duplicate_skeleton", "ids": [], "evidence": {"labels": dup}})
        if missing:
            extra.append({"severity": "error", "code": "missing_skeleton", "ids": [], "evidence": {"labels": missing}})
        if img.findall("polyline") or img.findall("points") or img.findall("box"):
            extra.append({"severity": "warning", "code": "non_skeleton_shapes", "ids": [], "evidence": {}})
        out[Path(img.get("name")).name] = {"width": int(img.get("width")), "height": int(img.get("height")),
                                           "landmarks": lms, "extra": extra}
    if root.findall("track"):
        for v in out.values():
            v["extra"].append({"severity": "error", "code": "track_not_shape", "ids": [], "evidence": {}})
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("xml", type=Path)
    ap.add_argument("--reference-image")
    ap.add_argument("--json", type=Path)
    a = ap.parse_args(argv)
    images = read_cvat_images(a.xml)
    report = {"file": a.xml.name, "images": {}}
    n_err = 0
    for name, im in images.items():
        issues = im["extra"] + structural_check(im["landmarks"], im["width"], im["height"])
        n_err += sum(i["severity"] == "error" for i in issues)
        states = [lm.state for lm in im["landmarks"]]
        entry = {"n_points": len(states), "visible": states.count("visible"),
                 "occluded": states.count("occluded"), "outside": states.count("outside"), "issues": issues}
        if a.reference_image and name != a.reference_image:
            entry["vs_reference"] = validate(images[a.reference_image]["landmarks"], im["landmarks"]).as_dict()
        report["images"][name] = entry
        print(f"{name}: {entry['visible']} visible / {entry['occluded']} occluded / {entry['outside']} outside, "
              f"{len(issues)} issue(s)")
        for i in issues:
            print(f"   [{i['severity']}] {i['code']} ids={i['ids']} {i['evidence']}")
        if "vs_reference" in entry:
            v = entry["vs_reference"]
            print(f"   vs {a.reference_image}: {v['status']} suspicious={v['suspicious_ids']}")
    if a.json:
        a.json.write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding="utf-8")
    return 1 if n_err else 0


if __name__ == "__main__":
    sys.exit(main())
