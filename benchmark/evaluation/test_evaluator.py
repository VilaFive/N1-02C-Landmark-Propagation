"""Synthetic tests with explicit numerical or rejection oracles; stdlib only."""
import copy
import csv
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import evaluator as ev
from synthetic import gold_object, make_fixture, prediction, write_json


class MetricTests(unittest.TestCase):
    def setUp(self):
        self.gold = gold_object(101)
        self.preds = {m: [prediction(self.gold, 1, m)] for m in ev.METHODS}

    def score(self, gold=None, preds=None, seeds=None):
        return ev.evaluate([self.gold] if gold is None else gold,
                           self.preds if preds is None else preds,
                           {"SYN01": 100} if seeds is None else seeds)

    def test_known_distances_and_occluded_coverage(self):
        result = self.score()
        m0, m1, m2 = result["summary"]
        self.assertEqual(m0["eligible_points"], 48)
        self.assertEqual(m0["valid_points"], 48)
        self.assertEqual(m0["nme_micro"], 0.05)
        self.assertEqual(m1["nme_micro"], 0.02)
        self.assertEqual(m2["nme_micro"], 0.01)
        self.assertEqual(m2["coverage"], 47 / 48)
        self.assertEqual(m2["lost_eligible_points"], 1)
        self.assertEqual(m0["gold_outside_points"], 2)
        self.assertEqual(m0["known_visibility_comparisons"], 0)
        self.assertEqual(m0["prediction_visibility_unknown"], 50)
        occluded = [r for r in result["visibility"] if r["method"] == "M0" and r["gold_visibility"] == "occluded"][0]
        self.assertEqual(occluded["valid_points"], 1)

    def test_common_support_does_not_reward_dropping_a_hard_point(self):
        # ID0 is deliberately hard for M0/M1; M2 drops it.
        for method in ("M0", "M1"):
            p = next(p for p in self.preds[method][0]["points"] if p["semantic_id"] == 0)
            p["x"] = self.gold["points"][0]["x"] + 100
            p["y"] = self.gold["points"][0]["y"]
        result = self.score()["summary"]
        self.assertAlmostEqual(result[0]["nme_micro"], (100 + 47 * 5) / 48 / 100)
        for row, expected in zip(result, (0.05, 0.02, 0.01)):
            self.assertEqual(row["common_support_points"], 47)
            self.assertEqual(row["common_nme_points"], 47)
            self.assertEqual(row["common_nme_micro"], expected)

    def test_gold_explicit_semantic_ids_can_be_shuffled(self):
        for sid, p in enumerate(self.gold["points"]):
            p["semantic_id"] = sid
        self.gold["points"].reverse()
        self.assertEqual(self.score()["summary"][0]["nme_micro"], 0.05)

    def test_missing_whole_object_reduces_coverage_and_empties_common(self):
        self.preds["M2"] = []
        summary = self.score()["summary"]
        self.assertEqual(summary[2]["coverage"], 0)
        self.assertEqual(summary[2]["missing_object_points"], 48)
        self.assertIsNone(summary[2]["nme_micro"])
        self.assertEqual(summary[0]["common_support_points"], 0)
        self.assertIsNone(summary[0]["common_nme_micro"])

    def test_seed_excluded_and_dense_prediction_counted(self):
        seed = gold_object(100)
        extra = gold_object(102)
        for m in ev.METHODS:
            self.preds[m].extend([prediction(seed, 0, m), prediction(extra, 2, m)])
        row = self.score([seed, self.gold])["summary"][0]
        self.assertEqual(row["frame_faces"], 1)
        self.assertEqual(row["excluded_seed_gold_frame_faces"], 1)
        self.assertEqual(row["unscored_prediction_frame_faces"], 2)

    def test_invalid_scale_retains_coverage_and_pixel_errors(self):
        self.gold["points"][14]["visibility"] = "occluded"
        for row in self.score()["summary"]:
            self.assertIsNone(row["nme_micro"])
            self.assertIsNone(row["common_nme_micro"])
            self.assertEqual(row["invalid_normalizer_frame_faces"], 1)
            self.assertEqual(row["nme_points"], 0)
            self.assertIsNotNone(row["error_px_mean"])
            self.assertGreater(row["coverage"], 0)

    def test_zero_scale_is_not_zero_nme(self):
        for sid in (14, 18, 22, 26):
            self.gold["points"][sid]["x"] = 400
        self.assertIsNone(self.score()["summary"][0]["nme_micro"])

    def test_empty_eligible_set_is_undefined(self):
        for p in self.gold["points"]:
            p.update(x=None, y=None, visibility="outside")
        row = self.score()["summary"][0]
        self.assertIsNone(row["coverage"])
        self.assertIsNone(row["nme_micro"])
        self.assertEqual(row["prediction_on_gold_outside"], 48)

    def test_all_lost_is_zero_coverage_and_undefined_nme(self):
        for p in self.preds["M2"][0]["points"]:
            p.update(state="lost", x=None, y=None, visibility="unknown")
        row = self.score()["summary"][2]
        self.assertEqual(row["coverage"], 0)
        self.assertEqual(row["lost_eligible_points"], 48)
        self.assertIsNone(row["nme_micro"])
        self.assertIsNone(row["error_px_mean"])

    def test_unknown_gold_excluded_without_losing_known_occluded(self):
        self.gold["points"][0]["visibility"] = "unknown"
        row = self.score()["summary"][0]
        self.assertEqual(row["eligible_points"], 47)
        self.assertEqual(row["gold_unknown_points"], 1)

    def test_micro_macro_and_complete_frame_denominators(self):
        second = gold_object(102)
        # Keep all four eye anchors and ID0: five eligible, d=100.
        for sid, p in enumerate(second["points"]):
            if sid not in (0, 14, 18, 22, 26):
                p.update(x=None, y=None, visibility="outside")
        for m in ev.METHODS:
            p = prediction(second, 2, "M0")
            # Set every proposed error to 10 px.
            for point in p["points"]:
                if point["state"] == "proposed":
                    g = second["points"][point["semantic_id"]]
                    point.update(x=g["x"] + 10, y=g["y"])
            self.preds[m].append(p)
        row = self.score([self.gold, second])["summary"][0]
        self.assertAlmostEqual(row["nme_micro"], (48 * .05 + 5 * .1) / 53)
        self.assertAlmostEqual(row["nme_macro"], .075)
        self.assertEqual(row["complete_nme_frame_faces"], 2)

    def test_region_and_landmark_denominators(self):
        result = self.score()
        rows = [r for r in result["regions"] if r["method"] == "M0"]
        self.assertEqual(len(rows), 7)
        self.assertEqual(sum(r["eligible_points"] for r in rows), 48)
        self.assertEqual(len(result["landmarks"]), 150)
        mouth = next(r for r in rows if r["region"] == "moitrong")
        self.assertEqual(mouth["eligible_points"], 6)

    def test_multiple_sequences_and_faces_never_join_by_array_order(self):
        other = gold_object(101, "SYN02")
        other["object_id"] = "another-driver"
        for m in ev.METHODS:
            self.preds[m].insert(0, prediction(other, 1, m))
        row = self.score([self.gold, other], seeds={"SYN01": 100, "SYN02": 100})["summary"][0]
        self.assertEqual(row["eligible_points"], 96)
        self.assertEqual(row["nme_micro"], .05)

    def test_known_visibility_mismatch_counted_separately(self):
        self.preds["M0"][0]["points"][48]["visibility"] = "visible"  # ID1 gold Occluded
        row = self.score()["summary"][0]
        self.assertEqual(row["known_visibility_comparisons"], 1)
        self.assertEqual(row["visibility_mismatches"], 1)
        self.assertEqual(row["nme_micro"], .05)

    def test_does_not_mutate_labels_or_predictions(self):
        original = copy.deepcopy((self.gold, self.preds))
        self.score()
        self.assertEqual(original, (self.gold, self.preds))

    def test_reject_malformed_points(self):
        variants = [dict(x=math_value, y=0) for math_value in (float("nan"), float("inf"), -1, 1000, True)]
        variants.extend([dict(x=None, y=10), dict(state="lost"), dict(semantic_id=49), dict(visibility="bad")])
        for changes in variants:
            with self.subTest(changes=changes):
                preds = copy.deepcopy(self.preds)
                # Reversed array: last slot is ID0, normally proposed.
                preds["M0"][0]["points"][-1].update(changes)
                with self.assertRaises(ValueError):
                    self.score(preds=preds)

    def test_reject_null_visible_or_occluded_gold(self):
        for visibility in ("visible", "occluded"):
            self.gold["points"][0].update(x=None, y=None, visibility=visibility)
            with self.assertRaises(ValueError):
                self.score()

    def test_reject_duplicate_objects_wrong_image_and_face(self):
        for field, value in (("image_id", "wrong.png"), ("width", 999), ("face_id", "wrong-driver")):
            with self.subTest(field=field):
                preds = copy.deepcopy(self.preds)
                preds["M0"][0][field] = value
                with self.assertRaises(ValueError):
                    self.score(preds=preds)
        self.preds["M0"].append(self.preds["M0"][0])
        with self.assertRaises(ValueError):
            self.score()

    def test_reject_missing_method_seed_and_no_target(self):
        with self.assertRaises(ValueError):
            self.score(preds={"M0": self.preds["M0"]})
        with self.assertRaises(ValueError):
            self.score(seeds={})
        with self.assertRaises(ValueError):
            self.score([gold_object(100)])


class AdapterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.manifest = make_fixture(self.root / "fixture")

    def load(self):
        return ev.load_inputs(self.manifest)

    def test_complete_adapter_known_answers_sparse_gold_invalid_scale(self):
        gold, predictions, seeds, metadata = self.load()
        tables = ev.evaluate(gold, predictions, seeds)
        m0, _, m2 = tables["summary"]
        self.assertEqual(m0["eligible_points"], 96)
        self.assertEqual(m0["nme_points"], 48)
        self.assertEqual(m0["nme_micro"], .05)
        self.assertEqual(m0["invalid_normalizer_frame_faces"], 1)
        self.assertEqual(m0["unscored_prediction_frame_faces"], 1)
        self.assertEqual(m2["valid_points"], 94)
        self.assertEqual(m2["common_support_points"], 94)
        self.assertEqual(m2["common_nme_points"], 47)
        self.assertEqual(seeds, {"SYN01": 100})
        self.assertEqual(metadata["prediction_freeze_revision"], "r2")

    def test_reject_real_manifest_before_opening_any_gold_or_freeze(self):
        manifest = json.loads(self.manifest.read_text())
        manifest["evidence_class"] = "authorized-local-dmd"
        write_json(self.manifest, manifest)
        original = Path.read_bytes
        reads = []
        def tracked(path):
            reads.append(path)
            return original(path)
        with patch.object(Path, "read_bytes", tracked):
            with self.assertRaisesRegex(ValueError, "Real evaluation disabled"):
                self.load()
        self.assertEqual(reads, [self.manifest])

    def test_reject_pending_gold_before_opening_labels(self):
        manifest = json.loads(self.manifest.read_text())
        manifest["gold"]["review_status"] = "pending_review"
        manifest["gold"]["file"] = "does-not-exist.json"
        write_json(self.manifest, manifest)
        with self.assertRaisesRegex(ValueError, "gold not opened"):
            self.load()

    def test_reject_checksum_tamper(self):
        path = self.manifest.parent / "freeze_SYN01_r2" / "pred_SYN01_M0.json"
        path.write_bytes(path.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "SHA256 mismatch"):
            self.load()

    def test_reject_manifest_freeze_and_gold_hash_tamper(self):
        initial = self.manifest.read_bytes()
        for target in ("gold", "freeze", "checksums"):
            self.manifest.write_bytes(initial)
            manifest = json.loads(initial)
            if target == "gold":
                manifest["gold"]["sha256"] = "0" * 64
            else:
                manifest["freezes"][0]["sha256" if target == "freeze" else "checksums_sha256"] = "0" * 64
            write_json(self.manifest, manifest)
            with self.assertRaisesRegex(ValueError, "SHA256 mismatch"):
                self.load()

    def change_artifact(self, filename, mutate):
        root = self.manifest.parent / "freeze_SYN01_r2"
        path = root / filename
        data = json.loads(path.read_text())
        mutate(data)
        write_json(path, data)
        lines = "\n".join(f"{ev.sha256(p.read_bytes())}  {p.name}" for p in sorted(root.iterdir()) if p.name != "checksums.sha256") + "\n"
        (root / "checksums.sha256").write_bytes(lines.encode("utf-8"))
        manifest = json.loads(self.manifest.read_text())
        manifest["freezes"][0]["sha256"] = ev.sha256((root / "freeze.json").read_bytes())
        manifest["freezes"][0]["checksums_sha256"] = ev.sha256(lines.encode())
        write_json(self.manifest, manifest)

    def test_reject_original_cvat_mapping_confusion(self):
        self.change_artifact("pred_SYN01_M0.json", lambda data: data[0].update(original_frame=1))
        with self.assertRaisesRegex(ValueError, "mapping mismatch"):
            self.load()

    def test_reject_incomplete_freeze(self):
        self.change_artifact("pred_SYN01_M0.json", lambda data: data.pop())
        with self.assertRaisesRegex(ValueError, "Incomplete frozen predictions"):
            self.load()

    def test_reject_duplicate_mapping(self):
        self.change_artifact("freeze.json", lambda data: data["input_frames"][1].update(original_frame=100))
        with self.assertRaisesRegex(ValueError, "mapping"):
            self.load()

    def test_reject_r1_and_wrong_normalizer(self):
        initial = self.manifest.read_bytes()
        for field, value in (("prediction_freeze_revision", "r1"), ("normalizer", {"id": "bbox"})):
            manifest = json.loads(initial)
            manifest[field] = value
            write_json(self.manifest, manifest)
            with self.assertRaises(ValueError):
                self.load()

    def test_reject_config_mismatch(self):
        self.change_artifact("run_SYN01.json", lambda data: data["algorithms"]["M1"].update(config_hash="bad"))
        with self.assertRaisesRegex(ValueError, "configuration mismatch"):
            self.load()

    def test_reject_path_escape_duplicate_json_and_nonfinite_json(self):
        for name in ("../outside", "C:/outside", "C:outside", "safe.json:stream", "..\\outside"):
            with self.subTest(name=name):
                with self.assertRaises(ValueError):
                    ev.child(self.root, name)
        for data in ('{"x": 1, "x": 2}', '{"x": NaN}', '{"x": Infinity}', '{"x": 1e999}'):
            with self.assertRaises(ValueError):
                ev.read_json(data)

    def test_reject_wrong_face_on_unscored_dense_frame(self):
        self.change_artifact("pred_SYN01_M1.json", lambda data: data[1].update(face_id="wrong-driver"))
        with self.assertRaisesRegex(ValueError, "stable driver"):
            self.load()

    def test_reject_cross_method_dimensions_on_unscored_dense_frame(self):
        self.change_artifact("pred_SYN01_M1.json", lambda data: data[1].update(width=1100))
        with self.assertRaisesRegex(ValueError, "Methods must share"):
            self.load()

    def test_reject_gold_original_frame_mismatch(self):
        path = self.manifest.parent / "gold.synthetic.json"
        gold = json.loads(path.read_text())
        gold[1]["frame_index"] = 1
        manifest = json.loads(self.manifest.read_text())
        manifest["gold"]["sha256"] = write_json(path, gold)
        write_json(self.manifest, manifest)
        with self.assertRaisesRegex(ValueError, "Gold image/original-frame"):
            self.load()

    def test_export_csv_blank_undefined_and_no_overwrite(self):
        gold, preds, seeds, metadata = self.load()
        tables = ev.evaluate(gold, preds, seeds)
        output = self.root / "report"
        ev.export_report(tables, metadata, output)
        with (output / "frames.csv").open(encoding="utf-8", newline="") as stream:
            rows = list(csv.DictReader(stream))
        invalid = [r for r in rows if r["original_frame"] == "103"]
        self.assertEqual(len(invalid), 3)
        self.assertTrue(all(r["nme_micro"] == "" for r in invalid))
        report = json.loads((output / "report.json").read_text(encoding="utf-8"))
        self.assertEqual(report["gold_sha256"], metadata["gold_sha256"])
        self.assertEqual(len(list(output.glob("*.csv"))), 7)
        with self.assertRaisesRegex(ValueError, "overwrite"):
            ev.export_report(tables, metadata, output)

    def test_cli_success_and_rejection(self):
        cli = Path(ev.__file__)
        output = self.root / "cli-report"
        args = [sys.executable, str(cli), "--manifest", str(self.manifest), "--output", str(output)]
        run = subprocess.run(args, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        run = subprocess.run(args, capture_output=True, text=True)
        self.assertEqual(run.returncode, 2)
        self.assertIn("overwrite", run.stderr)


if __name__ == "__main__":
    unittest.main()
