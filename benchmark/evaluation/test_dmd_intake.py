"""DMD-shaped regressions built only from synthetic coordinates/personas/bytes."""
import copy
import csv
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import dmd_intake as intake
import evaluator as ev
from synthetic import gold_object, make_fixture, write_json


def ref(root, path):
    return {"file": path.relative_to(root).as_posix(), "sha256": ev.sha256(path.read_bytes())}


def bundle(root, kind, objects):
    # No human approval is claimed: all artifacts and personas belong to the
    # synthetic-fixture evidence class, exercising the same review checks.
    folder = root / kind
    folder.mkdir()
    native = folder / "native.json"
    write_json(native, {"fixture_only": True, "kind": kind})
    xml = folder / "labels.xml"
    xml.write_bytes(b"<synthetic-only/>")
    normalized = folder / "normalized.json"
    write_json(normalized, objects)
    revision = "native-sha256:" + ev.sha256(native.read_bytes())
    decision = {"guideline": "VF50-BP1", "sequence_id": "SYN01", "decision": "reviewed", "checked_twice": True,
                "reviewer": "fixture-reviewer", "reviewed_at": "2026-12-06T10:00:00+07:00",
                "source_annotation_sha256": ev.sha256(native.read_bytes()), "xml_sha256": ev.sha256(xml.read_bytes())}
    write_json(folder / "decision.json", decision)
    release = {"guideline": "VF50-BP1", "sequence_id": "SYN01", "review_status": "reviewed", "checked_twice": True,
               "annotator": "fixture-author", "reviewer": "fixture-reviewer", "source_revision": revision,
               "native_annotation_sha256": ev.sha256(native.read_bytes()), "xml_sha256": ev.sha256(xml.read_bytes()),
               "normalized_sha256": ev.sha256(normalized.read_bytes()), "reviewed_at": decision["reviewed_at"],
               "review_decision_sha256": ev.sha256((folder / "decision.json").read_bytes())}
    frames = [o["frame_index"] for o in objects]
    if kind == "seed":
        release.update(seed_approved=True, original_frame=frames[0])
    else:
        release.update(release_revision="r02", original_frames=frames)
    write_json(folder / "release.json", release)
    entry = {"sequence_id": "SYN01", "revision": "r02" if kind == "gold" else "synthetic-seed-release",
             "frame_index_kind": "original",
             "review_status": "reviewed", "annotation_revision": revision,
             "annotator_id": "fixture-author", "reviewer_id": "fixture-reviewer"}
    if kind == "seed":
        entry.update(original_frame=frames[0], image_id=objects[0]["image_id"])
    else:
        entry["original_frames"] = frames
    for name, filename in (("native", "native.json"), ("xml", "labels.xml"), ("normalized", "normalized.json"),
                           ("decision", "decision.json"), ("release", "release.json")):
        entry[name] = ref(root, folder / filename)
    return entry


def fixture(root):
    old = make_fixture(root)
    gold = json.loads((root / "gold.synthetic.json").read_bytes())
    seed = gold_object(100)
    seed_entry = bundle(root, "seed", [seed])
    gold_entry = bundle(root, "gold", gold[1:])
    runner_seed = copy.deepcopy(seed)
    runner_seed.update(revision=seed_entry["annotation_revision"], guideline="VF50-BP1", review_status="reviewed")
    for sid, point in enumerate(runner_seed["points"]):
        point["semantic_id"] = sid
    write_json(root / "seed/runner-seed.json", runner_seed)
    seed_entry["runner_seed"] = ref(root, root / "seed/runner-seed.json")
    folder = root / "freeze_SYN01_r2"
    freeze = json.loads((folder / "freeze.json").read_bytes())
    freeze.update(source_head="a" * 40, source_worktree_modified=[], source_sha256={"fixture-source": "a" * 64},
                  build_provenance={"compiled_runtime_sha256": {"fixture-runtime": "b" * 64}})
    for key in ("input_status_sha256", "input_taxonomy_sha256", "input_checksums_manifest_sha256", "guideline_config_sha256"):
        freeze[key] = ev.sha256(key.encode())
    freeze["seed"] = {"revision": seed_entry["annotation_revision"], "file_sha256": seed_entry["runner_seed"]["sha256"],
                      "review_status": "reviewed", "reviewer": "fixture-reviewer"}
    csv_text = io.StringIO(newline="")
    writer = csv.DictWriter(csv_text, fieldnames=["sequence_id", "cvat_frame_index", "original_frame", "filename", "width", "height", "png_sha256"])
    writer.writeheader()
    for cvat, frame in enumerate(freeze["input_frames"]):
        writer.writerow({"sequence_id": "SYN01", "cvat_frame_index": cvat, "original_frame": frame["original_frame"],
                         "filename": frame["filename"], "width": 1000, "height": 800, "png_sha256": frame["png_sha256"]})
    (root / "mapping.csv").write_bytes(csv_text.getvalue().encode())
    freeze["input_mapping_sha256"] = ev.sha256((root / "mapping.csv").read_bytes())
    run = json.loads((folder / "run_SYN01.json").read_bytes())
    run.update(frames=4, originalFrameRange=[100, 103], methods=list(ev.METHODS),
               seedRevision=freeze["seed"]["revision"], seedSha256=freeze["seed"]["file_sha256"])
    seed_hash = intake.semantic_hash(next(iter(ev.index_objects([seed]).values())))
    for method in ev.METHODS:
        config = {"method": method.lower(), "algorithm": f"fixture-{method}", "config": {"windowSize": 21},
                  "ablation": {"ambiguityRejectionEnabled": method == "M2"}}
        freeze["methods"][method] = {"algorithm": f"fixture-{method}", "effective_config": config, "config_hash": intake.js_hash(config)}
        objects = json.loads((folder / f"pred_SYN01_{method}.json").read_bytes())
        for obj in objects:
            if method == "M0":
                for p in obj["points"]:
                    p.update(x=seed["points"][p["semantic_id"]]["x"], y=seed["points"][p["semantic_id"]]["y"])
            obj["original_prediction"] = [{**p, "face_id": obj["face_id"]} for p in obj["points"]]
        write_json(folder / f"pred_SYN01_{method}.json", objects)
        lineage = []
        for obj in objects:
            cvat = obj["frame_index"]
            lineage.append({"target": {"sequenceId": "SYN01", "frameIndex": cvat, "revision": freeze["seed"]["revision"]},
                            "target_original_frame": obj["original_frame"],
                            "source_draft_key": {"sequenceId": "SYN01", "frameIndex": cvat - 1, "revision": freeze["seed"]["revision"]},
                            "source_frame_index": obj["original_frame"] - 1, "image_id": obj["image_id"], "runtime_ms": 0.0,
                            "lineage": {"humanSeed": {"sequenceId": "SYN01", "originalFrame": 100, "cvatFrame": 0, "contentHash": seed_hash},
                                        "parentOriginalFrame": obj["original_frame"] - 1, "hops": cvat, "method": method,
                                        "algorithm": f"fixture-{method}", "configHash": freeze["methods"][method]["config_hash"], "generation": 1},
                            "loss_reasons": [{"faceId": obj["face_id"], "semanticId": p["semantic_id"], "reason": "tracker-lost"}
                                             for p in obj["points"] if p["state"] == "lost"]})
        write_json(folder / f"pred_SYN01_{method}.lineage.json", lineage)
        proposed = sum(p["state"] == "proposed" for o in objects for p in o["points"])
        run["algorithms"][method].update(algorithm_version=f"fixture-{method}", config_hash=freeze["methods"][method]["config_hash"],
                                          total_landmark_slots=150, proposed=proposed, lost=150 - proposed,
                                          lineage_file=f"pred_SYN01_{method}.lineage.json")
    write_json(folder / "run_SYN01.json", run)
    write_json(folder / "freeze.json", freeze)
    checks = "\n".join(f"{ev.sha256(p.read_bytes())}  {p.name}" for p in sorted(folder.iterdir()) if p.name != "checksums.sha256") + "\n"
    (folder / "checksums.sha256").write_bytes(checks.encode())
    entry = {"sequence_id": "SYN01", "directory": folder.name, "revision": "r2", "sha256": ev.sha256((folder / "freeze.json").read_bytes()),
             "checksums_sha256": ev.sha256(checks.encode()), "source_head": freeze["source_head"], "methods": freeze["methods"],
             "frozen_seed": freeze["seed"], "seed_content_hash": seed_hash, "expected_frames": 4, "width": 1000, "height": 800,
             "mapping": ref(root, root / "mapping.csv"), "declared_m1_m2_differences": [{"path": "ablation.ambiguityRejectionEnabled", "M1": False, "M2": True}]}
    manifest = {"schema": "vf047-evaluation-v2", "evidence_class": "synthetic-fixture", "split": "dev",
                "normalizer": intake.DEV_NORMALIZER, "prediction_freeze_revision": "r2", "freezes": [entry], "seeds": [seed_entry],
                "gold": {"revision": "r02", "review_status": "reviewed", "files": [gold_entry]}}
    path = root / "manifest.v2.synthetic.json"
    write_json(path, manifest)
    return path


class ReviewedIntakeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "fixture"
        self.path = fixture(self.root)
        self.manifest = json.loads(self.path.read_bytes())

    def save(self):
        write_json(self.path, self.manifest)

    def reseal(self, name, change):
        folder = self.root / "freeze_SYN01_r2"
        data = json.loads((folder / name).read_bytes())
        change(data)
        write_json(folder / name, data)
        checks = "\n".join(f"{ev.sha256(p.read_bytes())}  {p.name}" for p in sorted(folder.iterdir()) if p.name != "checksums.sha256") + "\n"
        (folder / "checksums.sha256").write_bytes(checks.encode())
        self.manifest["freezes"][0].update(sha256=ev.sha256((folder / "freeze.json").read_bytes()), checksums_sha256=ev.sha256(checks.encode()))
        self.save()

    def test_complete_reviewed_profile_still_identifies_synthetic_evidence(self):
        gold, preds, seeds, metadata = ev.load_inputs(self.path)
        rows = ev.evaluate(gold, preds, seeds)["summary"]
        self.assertEqual(metadata["evidence_class"], "synthetic-fixture")
        self.assertEqual(metadata["gold_revision"], "r02")
        self.assertEqual([r["nme_micro"] for r in rows], [0, .02, .01])
        self.assertEqual([r["invalid_normalizer_frame_faces"] for r in rows], [1, 1, 1])

    def test_prediction_validation_never_opens_gold_even_if_pending(self):
        self.manifest["gold"] = {"review_status": "pending_review", "file": "absent-gold.json"}
        self.save()
        original, opened = Path.read_bytes, []
        def tracked(path):
            opened.append(path)
            return original(path)
        with patch.object(Path, "read_bytes", tracked):
            intake.validate_predictions(self.path)
        self.assertFalse(any("gold" == p.parent.name for p in opened))

    def test_missing_or_wrong_revision_gold_refused_before_labels(self):
        for value in ("pending_review", "needs_correction", ""):
            self.manifest["gold"]["review_status"] = value
            self.save()
            with self.assertRaisesRegex(ValueError, "gold not opened"):
                ev.load_inputs(self.path)
        self.manifest["gold"].update(review_status="reviewed", revision="r01")
        self.save()
        with self.assertRaisesRegex(ValueError, "gold not opened"):
            ev.load_inputs(self.path)

    def test_same_person_cannot_review_even_with_case_change(self):
        self.manifest["gold"]["files"][0]["reviewer_id"] = "FIXTURE-AUTHOR"
        self.save()
        with self.assertRaisesRegex(ValueError, "reviewer must differ"):
            ev.load_inputs(self.path)

    def test_missing_decision_refuses_without_normalized_gold_read(self):
        self.manifest["gold"]["files"][0]["decision"]["sha256"] = "0" * 64
        self.save()
        original, opened = Path.read_bytes, []
        def tracked(path):
            opened.append(path)
            return original(path)
        with patch.object(Path, "read_bytes", tracked):
            with self.assertRaisesRegex(ValueError, "decision not bound"):
                ev.load_inputs(self.path)
        self.assertNotIn(self.root / "gold/normalized.json", opened)
        self.assertNotIn(self.root / "gold/native.json", opened)

    def test_wrong_annotation_revision_or_release_r01(self):
        self.manifest["gold"]["files"][0]["annotation_revision"] = "native-sha256:" + "0" * 64
        self.save()
        with self.assertRaisesRegex(ValueError, "annotation revision"):
            ev.load_inputs(self.path)

    def test_missing_seed_review_and_missing_exact_runner_seed_fail_closed(self):
        self.manifest["seeds"][0]["review_status"] = "pending_review"
        self.save()
        with self.assertRaisesRegex(ValueError, "seed: missing independent review"):
            ev.load_inputs(self.path)
        self.manifest["seeds"][0]["review_status"] = "reviewed"
        self.save()
        (self.root / "seed/runner-seed.json").unlink()
        with self.assertRaises(OSError):
            ev.load_inputs(self.path)

    def test_normalizer_and_split_cannot_be_changed(self):
        self.manifest["normalizer"] = {**intake.DEV_NORMALIZER, "id": "bbox"}
        self.save()
        with self.assertRaisesRegex(ValueError, "protocol"):
            ev.load_inputs(self.path)

    def test_lineage_revision_parent_and_generation(self):
        self.reseal("pred_SYN01_M1.lineage.json", lambda rows: rows[0]["target"].update(revision="other"))
        with self.assertRaisesRegex(ValueError, "revision"):
            intake.validate_predictions(self.path)

    def test_lineage_parent_skips_frame(self):
        self.reseal("pred_SYN01_M1.lineage.json", lambda rows: rows[1].update(source_frame_index=100))
        with self.assertRaisesRegex(ValueError, "parent"):
            intake.validate_predictions(self.path)

    def test_lineage_reseed_not_silent(self):
        self.reseal("pred_SYN01_M1.lineage.json", lambda rows: rows[1]["lineage"].update(generation=2))
        with self.assertRaisesRegex(ValueError, "generation"):
            intake.validate_predictions(self.path)

    def test_lineage_missing_frame(self):
        self.reseal("pred_SYN01_M2.lineage.json", lambda rows: rows.pop())
        with self.assertRaisesRegex(ValueError, "Missing lineage"):
            intake.validate_predictions(self.path)

    def test_prediction_missing_frame(self):
        self.reseal("pred_SYN01_M2.json", lambda rows: rows.pop())
        with self.assertRaisesRegex(ValueError, "Missing prediction"):
            intake.validate_predictions(self.path)

    def test_prediction_wrong_original_mapping(self):
        self.reseal("pred_SYN01_M2.json", lambda rows: rows[0].update(original_frame=1))
        with self.assertRaisesRegex(ValueError, "mapping"):
            intake.validate_predictions(self.path)

    def test_config_delta_cannot_be_silently_removed(self):
        self.manifest["freezes"][0]["declared_m1_m2_differences"] = []
        self.save()
        with self.assertRaisesRegex(ValueError, "Undeclared"):
            intake.validate_predictions(self.path)

    def test_seed_lineage_hash_mismatch(self):
        self.reseal("pred_SYN01_M2.lineage.json", lambda rows: rows[0]["lineage"]["humanSeed"].update(contentHash="0" * 64))
        with self.assertRaisesRegex(ValueError, "seed mismatch"):
            intake.validate_predictions(self.path)

    def test_templates_have_no_fake_pilot_events(self):
        folder = Path(__file__).parent
        for name in ("pilot_time_log.csv", "pilot_correction_log.csv"):
            with (folder / name).open(encoding="utf-8", newline="") as stream:
                reader = csv.DictReader(stream)
                self.assertIn("trial_id", reader.fieldnames)
                self.assertEqual(list(reader), [])

    def test_reviewed_local_seed_index_adapts_only_with_explicit_release_mapping(self):
        entry = self.manifest["seeds"][0]
        labels = json.loads((self.root / entry["normalized"]["file"]).read_bytes())
        labels[0]["frame_index"] = 0
        entry["normalized"]["sha256"] = write_json(self.root / entry["normalized"]["file"], labels)
        release_path = self.root / entry["release"]["file"]
        release = json.loads(release_path.read_bytes())
        release.update(cvat_frame_index=0, filename=labels[0]["image_id"], normalized_sha256=entry["normalized"]["sha256"])
        entry["release"]["sha256"] = write_json(release_path, release)
        entry["frame_index_kind"] = "cvat"
        self.save()
        gold, _, seeds, _ = ev.load_inputs(self.path)
        self.assertEqual(seeds, {"SYN01": 100})
        self.assertEqual(len(gold), 2)
        self.assertEqual(json.loads((self.root / entry["normalized"]["file"]).read_bytes())[0]["frame_index"], 0)

    def test_missing_or_mutated_immutable_prediction_refused(self):
        self.reseal("pred_SYN01_M1.json", lambda rows: rows[0].pop("original_prediction"))
        with self.assertRaisesRegex(ValueError, "original prediction"):
            intake.validate_predictions(self.path)

    def test_changed_runner_seed_bytes_refused(self):
        path = self.root / "seed/runner-seed.json"
        path.write_bytes(path.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "SHA256 mismatch"):
            ev.load_inputs(self.path)

    def test_missing_double_check_in_release_refused_before_gold_labels(self):
        entry = self.manifest["gold"]["files"][0]
        path = self.root / entry["release"]["file"]
        release = json.loads(path.read_bytes())
        release["checked_twice"] = False
        entry["release"]["sha256"] = write_json(path, release)
        self.save()
        with self.assertRaisesRegex(ValueError, "release not reviewed"):
            ev.load_inputs(self.path)

    def test_changed_producer_revision_refused(self):
        self.manifest["freezes"][0]["source_head"] = "b" * 40
        self.save()
        with self.assertRaisesRegex(ValueError, "producer source revision"):
            intake.validate_predictions(self.path)

    def test_intact_freeze_inputs_not_modified_by_validation(self):
        before = {p: p.read_bytes() for p in self.root.rglob('*') if p.is_file()}
        ev.load_inputs(self.path)
        self.assertEqual(before, {p: p.read_bytes() for p in before})


if __name__ == "__main__":
    unittest.main()
