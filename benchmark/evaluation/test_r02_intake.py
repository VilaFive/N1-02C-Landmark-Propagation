"""Synthetic positive, negative, and P0-regression tests for R02 evaluator intake."""
import copy
import csv
import hashlib
import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import dmd_intake as intake
import evaluator as ev
import gold_xml as gx
from synthetic import gold_object, prediction, write_json
from test_gold_xml import sources


def _py_js_norm(value):
    if isinstance(value, bool) or value is None or isinstance(value, (str, int)):
        return value
    if isinstance(value, float):
        return int(value) if value.is_integer() else value
    if isinstance(value, list):
        return [_py_js_norm(v) for v in value]
    if isinstance(value, dict):
        return {k: _py_js_norm(v) for k, v in value.items()}
    return value


def _py_js_hash(value):
    raw = json.dumps(_py_js_norm(value), ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _ref(root, path):
    return {"file": path.relative_to(root).as_posix(), "sha256": ev.sha256(path.read_bytes())}


def _make_manifest_freeze(root, seq, frames_meta, seed_obj, seed_sha, seed_hash, method,
                          round_id="S01-S05-20261209-approved",
                          evidence_class="synthetic-fixture", lose_id0=False):
    folder = root / "freezes" / seq / method
    folder.mkdir(parents=True, exist_ok=True)
    source_head = "a" * 40
    source_hashes = {"tracker_pairwise": "1" * 64}
    runtime_hashes = {"tracker_pairwise": "2" * 64}
    eff_cfg = {"method": method, "algorithm": f"{method.lower()}-v1", "options": {"winSize": 21}}
    cfg_sha = intake.js_hash(eff_cfg)
    approval = {
        "schema": "vf046-approved-config-v1",
        "method": method,
        "candidate_id": f"baseline-{method}",
        "algorithm_id": f"{method.lower()}-v1",
        "effective_config": eff_cfg,
        "config_sha256": cfg_sha,
        "source_head": source_head,
        "source_sha256": source_hashes,
        "runtime_sha256": runtime_hashes,
        "synthetic_only": evidence_class == "synthetic-fixture",
    }
    if evidence_class != "synthetic-fixture":
        approval.update(approval_id="APP-01", approved_by="PHai237", approved_at="2026-12-09T16:18:50+07:00")
    approval_path = root / "approvals" / f"{seq}_{method}_approved.json"
    approval_path.parent.mkdir(parents=True, exist_ok=True)
    write_json(approval_path, approval)
    approval_ref = _ref(root, approval_path)

    output_revision = f"approved-20261209-r01-{seq}-{method}"
    manifest_sha = hashlib.sha256(f"manifest-{round_id}-{seq}-{method}".encode()).hexdigest()

    preds, lineage = [], []
    for idx in range(1, len(frames_meta)):
        fmeta = frames_meta[idx]
        pts = []
        loss_reasons = []
        for sid in range(50):
            sp = seed_obj["points"][sid]
            if method == "M0":
                x, y = sp["x"], sp["y"]
                state = "lost" if x is None else "proposed"
            elif lose_id0 and sid == 0:
                x, y, state = None, None, "lost"
            else:
                dx = 0.0 if method == "M1" else 1.0
                dy = 2.0 if method == "M1" else 0.0
                if sp["x"] is None:
                    x, y, state = None, None, "lost"
                else:
                    x, y, state = sp["x"] + dx, sp["y"] + dy, "proposed"
            if state == "lost":
                loss_reasons.append({"faceId": seed_obj["object_id"], "semanticId": sid, "reason": "tracker-lost"})
            pts.append({"semantic_id": sid, "x": x, "y": y, "visibility": "unknown", "state": state})
        preds.append({
            "sequence_id": seq, "frame_id": fmeta["frame_id"], "frame_index": idx,
            "original_frame": fmeta["original_frame"], "face_id": seed_obj["object_id"],
            "width": 1000, "height": 800, "points": pts,
        })
        lineage.append({
            "target": {"sequenceId": seq, "frameIndex": idx, "revision": seed_obj["revision"]},
            "target_original_frame": fmeta["original_frame"],
            "source_draft_key": {"sequenceId": seq, "frameIndex": idx - 1, "revision": seed_obj["revision"]},
            "source_frame_index": frames_meta[idx - 1]["original_frame"],
            "image_id": fmeta["frame_id"],
            "runtime_ms": 1.25,
            "lineage": {
                "humanSeed": {"sequenceId": seq, "originalFrame": frames_meta[0]["original_frame"],
                              "cvatFrame": 0, "contentHash": seed_hash},
                "hops": idx, "generation": 1, "method": method,
                "algorithm": f"{method.lower()}-v1", "configHash": cfg_sha,
                "parentOriginalFrame": frames_meta[idx - 1]["original_frame"],
            },
            "loss_reasons": loss_reasons,
        })
    proposed = sum(p["state"] == "proposed" for o in preds for p in o["points"])
    nominal = len(preds) * 50
    summary = {
        "schema": "vf046-manifest-run-summary-v1", "status": "complete",
        "evidence_class": evidence_class, "sequence_id": seq,
        "frame_count": len(frames_meta), "target_steps": len(preds),
        "nominal_slots": nominal, "proposed": proposed, "lost": nominal - proposed,
        "method": method, "algorithm_id": f"{method.lower()}-v1",
        "config_sha256": cfg_sha, "output_revision": output_revision,
    }
    freeze = {
        "schema": "vf046-manifest-freeze-v1", "manifest_sha256": manifest_sha,
        "round_id": round_id, "sequence_id": seq, "evidence_class": evidence_class,
        "original_frame_range": [frames_meta[0]["original_frame"], frames_meta[-1]["original_frame"]],
        "seed": {"revision": seed_obj["revision"], "review_status": seed_obj["review_status"],
                 "reviewer": None if evidence_class == "synthetic-fixture" else "hanguyen1406",
                 "sha256": seed_sha},
        "taxonomy": {"guideline": "VF50-BP1"},
        "algorithm": {"candidate_id": f"baseline-{method}", "method": method,
                      "algorithm_id": f"{method.lower()}-v1", "effective_config": eff_cfg,
                      "config_sha256": cfg_sha},
        "source_head": source_head, "source_provenance": source_hashes,
        "runtime_provenance": runtime_hashes, "approved_config_sha256": approval_ref["sha256"],
        "input_frames": frames_meta,
        "summary_file": f"run_{seq}.json", "checksums_file": "checksums.sha256",
    }
    write_json(folder / f"pred_{seq}_{method}.json", preds)
    write_json(folder / f"pred_{seq}_{method}.lineage.json", lineage)
    write_json(folder / f"run_{seq}.json", summary)
    write_json(folder / "freeze.json", freeze)
    names = sorted(p.name for p in folder.iterdir())
    checks = "\n".join(f"{ev.sha256((folder / n).read_bytes())}  {n}" for n in names) + "\n"
    (folder / "checksums.sha256").write_text(checks, encoding="utf-8")
    spec_method_cfg = {
        "candidate_id": f"baseline-{method}", "algorithm_id": f"{method.lower()}-v1",
        "effective_config": eff_cfg, "config_sha256": cfg_sha,
        "source_head": source_head, "source_sha256": source_hashes,
        "runtime_sha256": runtime_hashes, "approved_config_sha256": approval_ref["sha256"],
    }
    if evidence_class != "synthetic-fixture":
        spec_method_cfg.update(approval_id="APP-01", approved_by="PHai237", approved_at="2026-12-09T16:18:50+07:00")
    spec_binding = {
        "manifest_sha256": manifest_sha,
        "manifest_input_package_path": f"04_tracking/{seq}/manifest-{method}.json",
        "output_revision": output_revision,
        "approved_config_sha256": approval_ref["sha256"],
    }
    mf_entry = {
        "directory": folder.relative_to(root).as_posix(),
        "sha256": ev.sha256((folder / "freeze.json").read_bytes()),
        "checksums_sha256": ev.sha256((folder / "checksums.sha256").read_bytes()),
        "approved_config": approval_ref,
    }
    return mf_entry, spec_method_cfg, spec_binding, nominal


class TestR02Metrics(unittest.TestCase):
    def test_p95_and_pck_5px_exact_visible_eligible_and_lost_counts_as_fail(self):
        gold = gold_object(101)
        preds = {m: [prediction(gold, 1, m)] for m in ev.METHODS}
        for p in preds["M0"][0]["points"]:
            sid = p["semantic_id"]
            if p["state"] == "proposed":
                g = gold["points"][sid]
                if sid == 0:
                    p.update(x=g["x"] + 3.0, y=g["y"] + 4.0)  # exact 5.0 px -> PASS
                elif sid == 2:
                    p.update(x=g["x"] + 5.1, y=g["y"])  # 5.1 px -> FAIL
                else:
                    p.update(x=g["x"] + 3.0, y=g["y"])  # 3.0 px -> PASS
        summary = ev.evaluate([gold], preds, {"SYN01": 100})["summary"]
        m0, _, m2 = summary
        self.assertEqual(m0["pck_5px_eligible_points"], 47)
        self.assertEqual(m0["pck_5px_hits"], 46)
        self.assertAlmostEqual(m0["pck_5px"], 46 / 47)
        self.assertAlmostEqual(m0["error_px_p95"], 3.0)
        self.assertEqual(m2["pck_5px_eligible_points"], 47)
        self.assertEqual(m2["pck_5px_hits"], 46)
        self.assertAlmostEqual(m2["pck_5px"], 46 / 47)
        vis_tables = ev.evaluate([gold], preds, {"SYN01": 100})["visibility"]
        occ_row = next(r for r in vis_tables if r["method"] == "M0" and r["gold_visibility"] == "occluded")
        self.assertEqual(occ_row["pck_5px_eligible_points"], 0)
        self.assertIsNone(occ_row["pck_5px"])

    def test_s03_invalid_normalizer_reports_nme_none_but_retains_coverage_p95_pck(self):
        gold = gold_object(1266, "S03")
        for sid in range(14, 22):
            gold["points"][sid]["visibility"] = "occluded"
        for sid in range(22, 30):
            gold["points"][sid].update(x=None, y=None, visibility="outside")
        preds = {m: [prediction(gold, 6, m)] for m in ev.METHODS}
        tables = ev.evaluate([gold], preds, {"S03": 1260}, splits={"S03": "locked_eval"})
        m1 = next(r for r in tables["splits"] if r["method"] == "M1" and r["split"] == "locked_eval")
        self.assertIsNone(m1["nme_micro"])
        self.assertIsNone(m1["nme_macro"])
        self.assertIsNone(m1["common_nme_micro"])
        self.assertEqual(m1["invalid_normalizer_frame_faces"], 1)
        self.assertGreater(m1["coverage"], 0.9)
        self.assertAlmostEqual(m1["error_px_p95"], 2.0)
        self.assertEqual(m1["pck_5px_eligible_points"], 31)
        self.assertEqual(m1["pck_5px"], 1.0)
        self.assertTrue(all(r["normalizer_status"] == "anchor_not_visible" for r in tables["points"]))


class TestR02GoldXml(unittest.TestCase):
    def test_accepts_r02_revision_and_s01_s02_manifest_shapes(self):
        objects = [gold_object(3906, "S01"), gold_object(3912, "S01")]
        xml_bytes, mapping_bytes = sources(objects)
        rows = list(csv.DictReader(io.StringIO(mapping_bytes.decode())))
        s01_manifest = {
            "round": "R02_20261208", "revision": "S01-BP1-20261208-r01",
            "guideline_version": "VF50-BP1", "sequence_id": "S01",
            "review_status": "pending_review",
            "annotations_xml_sha256": ev.sha256(xml_bytes),
            "mapping_sha256": ev.sha256(mapping_bytes),
            "frames": [{"cvat_frame_index": int(r["cvat_frame_index"]),
                        "original_frame": int(r["original_frame"]),
                        "filename": r["filename"], "png_sha256": r["png_sha256"]} for r in rows],
        }
        gx.check_source_manifest(json.dumps(s01_manifest).encode(), xml_bytes, mapping_bytes,
                                 "S01", "S01-BP1-20261208-r01")
        converted = gx.convert(xml_bytes, mapping_bytes, "S01", [3906, 3912],
                               "S01-BP1-20261208-r01", "driver")
        self.assertEqual(converted[0]["source_annotation_revision"], "S01-BP1-20261208-r01")

        objects_s02 = [gold_object(696, "S02")]
        xml2, map2 = sources(objects_s02)
        rows2 = list(csv.DictReader(io.StringIO(map2.decode())))
        s02_manifest = {
            "revision": "S02-BP1-20261208-r01", "sequence": "S02", "guideline": "VF50-BP1",
            "status": "pending_review", "native_xml_sha256": ev.sha256(xml2),
            "frames": [{"cvat_frame_index": int(r["cvat_frame_index"]),
                        "original_frame": int(r["original_frame"]),
                        "filename": r["filename"], "width": int(r["width"]),
                        "height": int(r["height"]), "input_sha256": r["png_sha256"]} for r in rows2],
        }
        gx.check_source_manifest(json.dumps(s02_manifest).encode(), xml2, map2,
                                 "S02", "S02-BP1-20261208-r01")

    def test_rejects_wrong_sequence_prefix_or_malformed_revision(self):
        objects = [gold_object(3906, "S01")]
        xml_bytes, mapping_bytes = sources(objects)
        with self.assertRaises(ValueError):
            gx.convert(xml_bytes, mapping_bytes, "S01", [3906], "S02-BP1-20261208-r01", "driver")
        with self.assertRaises(ValueError):
            gx.convert(xml_bytes, mapping_bytes, "S01", [3906], "S01-final", "driver")


class TestR02ManifestFreezeIntake(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "r02_fixture"
        self.root.mkdir(parents=True)
        if shutil.which("node") is None:
            patcher = patch.object(intake, "js_hash", side_effect=_py_js_hash)
            patcher.start()
            self.addCleanup(patcher.stop)

    def _build_fixture(self, include_60_gold=False, evidence_class="synthetic-fixture"):
        round_id = "S01-S05-20261209-approved"
        seq_specs = [
            ("S01", "dev", 3900, 21 if include_60_gold else 4, "pvd2201"),
            ("S02", "dev", 690, 21 if include_60_gold else 4, "hung-1503"),
            ("S03", "locked_eval", 1260, 21 if include_60_gold else 4, "pvd2201"),
            ("S04", "locked_eval", 2000, 3, None),
            ("S05", "eval_only", 3000, 3, None),
        ]
        spec = {
            "schema": "vf047-trusted-round-spec-v1",
            "round_id": round_id,
            "counts": {
                "sequences": 5, "methods": 3, "manifests": 15,
                "input_frames_unique": sum(s[3] for s in seq_specs),
                "nominal_target_slots": 0, "landmarks_per_target": 50,
            },
            "approved_methods": {},
            "sequences": {},
        }
        manifest = {
            "schema": "vf047-evaluation-r02-v1",
            "round_id": round_id,
            "evidence_class": evidence_class,
            "normalizer": intake.DEV_NORMALIZER,
            "protocol": intake.R02_PROTOCOL,
            "sequences": [],
            "seeds": [],
            "gold": {"review_status": "reviewed", "files": [], "expected_frame_set": []},
        }
        total_nominal = 0
        for seq, split, start_f, count, annotator in seq_specs:
            frames_meta = []
            ordered_frames = []
            map_rows = []
            for idx in range(count):
                orig = start_f + idx
                # Mirror real trusted-round-spec frame_id ("S01-f003900") vs gold filename ("S01_f003900.original.png")
                fid = f"{seq}-f{orig:06d}"
                fname = f"{seq}_f{orig:06d}.original.png"
                img_sha = hashlib.sha256(f"{seq}-{orig}".encode()).hexdigest()
                frames_meta.append({"frame_id": fid, "frame_index": idx, "original_frame": orig, "sha256": img_sha})
                ordered_frames.append({"frame_index": idx, "original_frame": orig, "frame_id": fid,
                                       "width": 1000, "height": 800, "sha256": img_sha})
                map_rows.append({"sequence_id": seq, "cvat_frame_index": str(idx), "original_frame": str(orig),
                                 "filename": fname, "width": "1000", "height": "800", "png_sha256": img_sha})

            seed_obj = gold_object(start_f, seq)
            seed_status = "synthetic_fixture" if evidence_class == "synthetic-fixture" else "reviewed"
            seed_obj.update(image_id=map_rows[0]["filename"], object_id="driver",
                            revision=f"seed-{seq}-r01", review_status=seed_status, guideline="VF50-BP1")
            seed_path = self.root / "seeds" / f"{seq}_seed.json"
            seed_path.parent.mkdir(parents=True, exist_ok=True)
            write_json(seed_path, seed_obj)
            seed_sha = ev.sha256(seed_path.read_bytes())
            seed_hash = intake.semantic_hash(next(iter(ev.index_objects([seed_obj]).values())))

            mfreezes = {}
            spec_methods = {}
            for m in ev.METHODS:
                mf_entry, spec_mcfg, spec_bind, nom = _make_manifest_freeze(
                    self.root, seq, frames_meta, seed_obj, seed_sha, seed_hash, m,
                    round_id=round_id, evidence_class=evidence_class, lose_id0=(m == "M2"))
                mfreezes[m] = mf_entry
                spec["approved_methods"][m] = spec_mcfg
                spec_methods[m] = spec_bind
                total_nominal += nom

            spec["sequences"][seq] = {
                "split": split, "source_split_identifier": split,
                "reviewed_seed": {
                    "revision": seed_obj["revision"], "status": seed_status,
                    "reviewer": None if evidence_class == "synthetic-fixture" else "hanguyen1406",
                    "sha256": seed_sha,
                },
                "frame_count": count, "ordered_frames": ordered_frames, "methods": spec_methods,
            }
            manifest["sequences"].append({
                "sequence_id": seq, "split": split, "freeze_format": "vf046-manifest-freeze-v1",
                "seed_content_hash": seed_hash, "method_freezes": mfreezes,
            })
            manifest["seeds"].append({
                "sequence_id": seq, "review_status": seed_status,
                "runner_seed": _ref(self.root, seed_path),
            })

            if annotator is None:
                continue

            if seq in ("S01", "S02"):
                legacy_n = 4 if include_60_gold else 1
                new_n = 16 if include_60_gold else 1
                batches = [
                    ("r02", "r3", list(range(start_f + 1, start_f + 1 + legacy_n))),
                    ("R02_20261208", f"{seq}-BP1-20261208-r01",
                     list(range(start_f + 1 + legacy_n, start_f + 1 + legacy_n + new_n))),
                ]
            else:
                new_n = 20 if include_60_gold else 2
                batches = [("R02_20261208", f"{seq}-BP1-20261208-r01", list(range(start_f + 1, start_f + 1 + new_n)))]

            for batch_rev, src_rev, target_frames in batches:
                g_objs = []
                for tf in target_frames:
                    o = gold_object(tf, seq)
                    o["object_id"] = "driver"
                    o["image_id"] = f"{seq}_f{tf:06d}.original.png"
                    if seq == "S03":
                        for sid in range(14, 22):
                            o["points"][sid]["visibility"] = "occluded"
                        for sid in range(22, 30):
                            o["points"][sid].update(x=None, y=None, visibility="outside")
                    g_objs.append(o)
                xml_bytes, _ = sources(g_objs)
                s_map = io.StringIO(newline="")
                fields = ["sequence_id", "cvat_frame_index", "original_frame", "filename", "width", "height", "png_sha256"]
                w = csv.DictWriter(s_map, fieldnames=fields)
                w.writeheader()
                g_rows = []
                for local_idx, o in enumerate(g_objs):
                    f_row = next(r for r in map_rows if int(r["original_frame"]) == o["frame_index"])
                    row = {**f_row, "cvat_frame_index": str(local_idx)}
                    w.writerow(row)
                    g_rows.append(row)
                g_map_bytes = s_map.getvalue().encode("utf-8")
                src_dir = self.root / "gold_src" / f"{seq}_{src_rev}"
                src_dir.mkdir(parents=True, exist_ok=True)
                (src_dir / "annotations.xml").write_bytes(xml_bytes)
                (src_dir / "mapping.csv").write_bytes(g_map_bytes)
                src_manifest = {
                    "revision": src_rev, "sequence_id": seq, "guideline_version": "VF50-BP1",
                    "review_status": "pending_review",
                    "annotations_xml_sha256": ev.sha256(xml_bytes),
                    "mapping_sha256": ev.sha256(g_map_bytes),
                    "frames": [{"cvat_frame_index": int(r["cvat_frame_index"]),
                                "original_frame": int(r["original_frame"]),
                                "filename": r["filename"], "png_sha256": r["png_sha256"]} for r in g_rows],
                }
                write_json(src_dir / "source_manifest.json", src_manifest)
                req_dir = self.root / "gold" / f"{seq}_{src_rev}"
                req = gx.prepare(src_dir / "annotations.xml", src_dir / "mapping.csv",
                                 src_dir / "source_manifest.json", seq, target_frames, src_rev,
                                 annotator, "hanguyen1406", req_dir, face_id="driver",
                                 batch_revision=batch_rev)
                dec = json.loads((req_dir / "decision.PENDING.template.json").read_bytes())
                dec.update(decision="reviewed", checked_twice=True, reviewed_at="2026-12-09T17:03:28+07:00")
                write_json(req_dir / "decision.json", dec)
                entry = {k: req[k] for k in ("sequence_id", "original_frames", "source_format",
                                             "source_annotation_revision", "annotation_revision",
                                             "annotator_id", "reviewer_id", "frame_index_kind")}
                entry.update(revision=batch_rev, review_status="reviewed",
                             review_request=_ref(self.root, req_dir / "review_request.json"),
                             decision=_ref(self.root, req_dir / "decision.json"))
                manifest["gold"]["files"].append(entry)
                manifest["gold"]["expected_frame_set"].extend([[seq, f] for f in target_frames])

        spec["counts"]["nominal_target_slots"] = total_nominal
        spec_path = self.root / "trusted-round-spec.v1.json"
        write_json(spec_path, spec)
        spec_ref = _ref(self.root, spec_path)
        manifest["trusted_round_spec"] = spec_ref
        mpath = self.root / "manifest.r02.json"
        write_json(mpath, manifest)
        return mpath, manifest, spec_ref["sha256"]

    def _reseal_freeze(self, mpath, manifest, seq_idx, method):
        mf = manifest["sequences"][seq_idx]["method_freezes"][method]
        fdir = self.root / mf["directory"]
        names = sorted(p.name for p in fdir.iterdir() if p.name != "checksums.sha256")
        checks = "\n".join(f"{ev.sha256((fdir / n).read_bytes())}  {n}" for n in names) + "\n"
        (fdir / "checksums.sha256").write_text(checks, encoding="utf-8")
        mf["sha256"] = ev.sha256((fdir / "freeze.json").read_bytes())
        mf["checksums_sha256"] = ev.sha256((fdir / "checksums.sha256").read_bytes())
        write_json(mpath, manifest)

    def test_60_gold_mixed_legacy_and_r02_with_trusted_spec_and_split_outputs(self):
        mpath, _, spec_sha = self._build_fixture(include_60_gold=True)
        gold, preds, seeds, meta = ev.load_inputs(mpath, expected_spec_sha256=spec_sha)
        self.assertEqual(meta["gold_count"], 60)
        self.assertEqual(meta["trusted_round_spec_sha256"], spec_sha)
        self.assertTrue(meta["round_complete"])
        self.assertEqual(meta["freeze_count"], 15)
        self.assertEqual(meta["sequences_without_gold"],
                         [{"sequence_id": "S04", "split": "locked_eval"},
                          {"sequence_id": "S05", "split": "eval_only"}])
        tables = ev.evaluate(gold, preds, seeds, splits=meta["sequence_splits"])
        dev_m1 = next(r for r in tables["splits"] if r["method"] == "M1" and r["split"] == "dev")
        locked_m1 = next(r for r in tables["splits"] if r["method"] == "M1" and r["split"] == "locked_eval")
        eval_only_m1 = next(r for r in tables["splits"] if r["method"] == "M1" and r["split"] == "eval_only")
        self.assertEqual(dev_m1["frame_faces"], 40)
        self.assertIsNotNone(dev_m1["nme_micro"])
        self.assertEqual(locked_m1["frame_faces"], 20)
        self.assertIsNone(locked_m1["nme_micro"])
        self.assertEqual(locked_m1["invalid_normalizer_frame_faces"], 20)
        self.assertIsNotNone(locked_m1["error_px_p95"])
        self.assertIsNotNone(locked_m1["pck_5px"])
        self.assertEqual(eval_only_m1["eligible_points"], 0)
        self.assertIsNone(eval_only_m1["coverage"])
        self.assertIsNone(eval_only_m1["nme_micro"])

        out_dir = self.root / "report_out"
        has_mpl = True
        try:
            import matplotlib  # noqa: F401
        except ImportError:
            has_mpl = False
        ev.export_report(tables, meta, out_dir, plots=has_mpl)
        # Verify NO pooled cross-split accuracy in CSV, JSON, Markdown, or plots
        with (out_dir / "summary.csv").open(encoding="utf-8") as stream:
            summary_csv = list(csv.DictReader(stream))
        self.assertIn("split", summary_csv[0])
        self.assertEqual(len(summary_csv), 9)  # 3 methods x 3 splits
        with (out_dir / "regions.csv").open(encoding="utf-8") as stream:
            regions_csv = list(csv.DictReader(stream))
        self.assertIn("split", regions_csv[0])
        report_json = json.loads((out_dir / "report.json").read_bytes())
        self.assertNotIn("summary", report_json)
        self.assertIn("summary_by_split", report_json)
        self.assertEqual(len(report_json["splits"]), 9)
        md = (out_dir / "summary.md").read_text(encoding="utf-8")
        self.assertNotIn("DMD dev evaluation", md)
        self.assertIn("S04 (locked_eval)", md)
        self.assertIn("S05 (eval_only)", md)
        self.assertIn("| M1 | S04 | locked_eval | 0 | 0 | N/A | N/A | N/A | N/A |", md)
        self.assertIn("| M1 | S05 | eval_only | 0 | 0 | N/A | N/A | N/A | N/A |", md)
        if has_mpl:
            self.assertTrue((out_dir / "comparison.svg").is_file())
            self.assertTrue((out_dir / "errors.svg").is_file())
            svg_text = (out_dir / "comparison.svg").read_text(encoding="utf-8")
            self.assertIn("do not pool splits", svg_text)

    def test_p0_1_reject_missing_s05_12_of_15_freezes(self):
        mpath, manifest, spec_sha = self._build_fixture()
        manifest["sequences"] = [s for s in manifest["sequences"] if s["sequence_id"] != "S05"]
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_p0_1_reject_extra_or_duplicate_sequence(self):
        mpath, manifest, spec_sha = self._build_fixture()
        extra = copy.deepcopy(manifest["sequences"][0])
        extra["sequence_id"] = "S06"
        manifest["sequences"].append(extra)
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_p0_2_reject_wrong_independent_trusted_spec_sha256(self):
        mpath, _, _ = self._build_fixture()
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256="0" * 64)

    def test_p0_2_reject_mutated_round_id_even_with_recomputed_checksums(self):
        mpath, manifest, spec_sha = self._build_fixture()
        fdir = self.root / manifest["sequences"][0]["method_freezes"]["M1"]["directory"]
        freeze = json.loads((fdir / "freeze.json").read_bytes())
        freeze["round_id"] = "R99_TAMPERED"
        write_json(fdir / "freeze.json", freeze)
        self._reseal_freeze(mpath, manifest, 0, "M1")
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_p0_2_reject_mutated_manifest_sha256_even_with_recomputed_checksums(self):
        mpath, manifest, spec_sha = self._build_fixture()
        fdir = self.root / manifest["sequences"][0]["method_freezes"]["M1"]["directory"]
        freeze = json.loads((fdir / "freeze.json").read_bytes())
        freeze["manifest_sha256"] = "f" * 64
        write_json(fdir / "freeze.json", freeze)
        self._reseal_freeze(mpath, manifest, 0, "M1")
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_p0_2_reject_mutated_output_revision_even_with_recomputed_checksums(self):
        mpath, manifest, spec_sha = self._build_fixture()
        fdir = self.root / manifest["sequences"][0]["method_freezes"]["M1"]["directory"]
        run = json.loads((fdir / "run_S01.json").read_bytes())
        run["output_revision"] = "S01-M1-tampered"
        write_json(fdir / "run_S01.json", run)
        self._reseal_freeze(mpath, manifest, 0, "M1")
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_real_dmd_rejects_missing_trusted_spec_sha_or_non_600_89250_counts(self):
        mpath, _, spec_sha = self._build_fixture(evidence_class="authorized-local-dmd")
        # Missing independent Lead SHA256 -> refused
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath)
        # Small fixture counts (not 600 frames / 89250 nominal slots) -> refused for real DMD
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_p1_reject_missing_or_modified_r02_protocol(self):
        mpath, manifest, spec_sha = self._build_fixture()
        manifest["protocol"] = dict(intake.R02_PROTOCOL, pck_threshold_px=10.0)
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_reject_wrong_split_mapping_for_locked_sequences(self):
        mpath, manifest, spec_sha = self._build_fixture()
        manifest["sequences"][2]["split"] = "dev"
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_reject_missing_method_freeze(self):
        mpath, manifest, spec_sha = self._build_fixture()
        del manifest["sequences"][0]["method_freezes"]["M2"]
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_reject_pending_gold_without_opening_xml(self):
        mpath, manifest, spec_sha = self._build_fixture()
        manifest["gold"]["files"][0]["review_status"] = "pending_review"
        write_json(mpath, manifest)
        with self.assertRaises(ValueError):
            intake.load_r02_inputs(mpath, expected_spec_sha256=spec_sha)

    def test_r02_prediction_only_validation_never_opens_pending_gold(self):
        mpath, manifest, spec_sha = self._build_fixture()
        manifest["gold"]["review_status"] = "pending_review"
        write_json(mpath, manifest)
        _, _, _, _, _, _, _, _, splits, _, audit = intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)
        self.assertEqual(len(audit), 5)
        self.assertEqual(splits["S03"], "locked_eval")

    def test_reject_lost_point_with_coordinates(self):
        mpath, manifest, spec_sha = self._build_fixture()
        s01_m2 = self.root / manifest["sequences"][0]["method_freezes"]["M2"]["directory"]
        pred_path = s01_m2 / "pred_S01_M2.json"
        preds = json.loads(pred_path.read_bytes())
        preds[0]["points"][0]["x"] = 10.0
        preds[0]["points"][0]["y"] = 20.0
        write_json(pred_path, preds)
        self._reseal_freeze(mpath, manifest, 0, "M2")
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath, expected_spec_sha256=spec_sha)

    def test_reject_lost_point_recovery_in_lineage(self):
        mpath2, manifest2, spec_sha2 = self._build_fixture()
        s01_m2 = self.root / manifest2["sequences"][0]["method_freezes"]["M2"]["directory"]
        pred_path = s01_m2 / "pred_S01_M2.json"
        lin_path = s01_m2 / "pred_S01_M2.lineage.json"
        preds = json.loads(pred_path.read_bytes())
        lin = json.loads(lin_path.read_bytes())
        preds[1]["points"][0].update(x=201.0, y=200.0, state="proposed")
        lin[1]["loss_reasons"] = [r for r in lin[1]["loss_reasons"] if r["semanticId"] != 0]
        write_json(pred_path, preds)
        write_json(lin_path, lin)
        run = json.loads((s01_m2 / "run_S01.json").read_bytes())
        run["proposed"] += 1
        run["lost"] -= 1
        write_json(s01_m2 / "run_S01.json", run)
        self._reseal_freeze(mpath2, manifest2, 0, "M2")
        with self.assertRaises(ValueError):
            intake.validate_r02_predictions(mpath2, expected_spec_sha256=spec_sha2)

    def test_reject_native_reviewed_bundle_with_wrong_unrelated_image_in_r02(self):
        mpath, manifest, spec_sha = self._build_fixture()
        # Replace S01's first gold entry with a legacy native reviewed bundle pointing to WRONG_UNRELATED_IMAGE.png
        bad_dir = self.root / "gold" / "native_bad"
        bad_dir.mkdir(parents=True, exist_ok=True)
        bad_gold = gold_object(3901, "S01")
        bad_gold.update(image_id="WRONG_UNRELATED_IMAGE.png", object_id="driver",
                        guideline="VF50-BP1", review_status="reviewed")
        norm_p = bad_dir / "normalized.json"
        native_p = bad_dir / "native.json"
        xml_p = bad_dir / "labels.xml"
        write_json(norm_p, [bad_gold])
        write_json(native_p, {"raw": True})
        xml_p.write_text("<annotations/>", encoding="utf-8")
        native_sha = ev.sha256(native_p.read_bytes())
        xml_sha = ev.sha256(xml_p.read_bytes())
        norm_sha = ev.sha256(norm_p.read_bytes())
        dec_p = bad_dir / "decision.json"
        write_json(dec_p, {
            "decision": "reviewed", "checked_twice": True, "guideline": "VF50-BP1",
            "sequence_id": "S01", "reviewer": "hanguyen1406",
            "reviewed_at": "2026-12-09T17:03:28+07:00",
            "source_annotation_sha256": native_sha, "xml_sha256": xml_sha,
        })
        dec_sha = ev.sha256(dec_p.read_bytes())
        rel_p = bad_dir / "release.json"
        write_json(rel_p, {
            "review_status": "reviewed", "guideline": "VF50-BP1", "checked_twice": True,
            "annotator": "pvd2201", "reviewer": "hanguyen1406",
            "source_revision": f"native-sha256:{native_sha}",
            "sequence_id": "S01", "release_revision": "r02", "original_frames": [3901],
            "reviewed_at": "2026-12-09T17:03:28+07:00",
            "native_annotation_sha256": native_sha, "xml_sha256": xml_sha,
            "normalized_sha256": norm_sha, "review_decision_sha256": dec_sha,
        })
        manifest["gold"]["files"][0] = {
            "sequence_id": "S01", "revision": "r02", "review_status": "reviewed",
            "frame_index_kind": "original", "original_frames": [3901],
            "annotation_revision": f"native-sha256:{native_sha}",
            "annotator_id": "pvd2201", "reviewer_id": "hanguyen1406",
            "release": _ref(self.root, rel_p), "decision": _ref(self.root, dec_p),
            "native": _ref(self.root, native_p), "xml": _ref(self.root, xml_p),
            "normalized": _ref(self.root, norm_p),
        }
        write_json(mpath, manifest)
        with self.assertRaisesRegex(ValueError, "cvat-images-xml-v1"):
            intake.load_r02_inputs(mpath, expected_spec_sha256=spec_sha)

    def test_reject_real_r02_cli_without_score_r02_flag(self):
        mpath, manifest, _ = self._build_fixture()
        manifest["evidence_class"] = "authorized-local-dmd"
        write_json(mpath, manifest)
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).parent / "evaluator.py"),
             "--manifest", str(mpath), "--output", str(self.root / "cli_out")],
            capture_output=True, text=True,
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("--score-r02", proc.stderr)


if __name__ == "__main__":
    unittest.main()
