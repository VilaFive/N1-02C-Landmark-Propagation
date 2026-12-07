"""Synthetic Shape conversion and review gates; never loads real labels."""
import copy
import csv
import io
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

import dmd_intake as intake
import evaluator as ev
import gold_xml as gx
from synthetic import gold_object, write_json
from test_dmd_intake import fixture, ref


def sources(objects):
    root = ET.Element("annotations")
    ET.SubElement(root, "version").text = "1.1"
    stream = io.StringIO(newline="")
    fields = ["sequence_id", "cvat_frame_index", "original_frame", "filename", "width", "height", "png_sha256"]
    writer = csv.DictWriter(stream, fieldnames=fields)
    writer.writeheader()
    for cvat, o in enumerate(objects):
        writer.writerow(dict(zip(fields, [o["sequence_id"], cvat, o["frame_index"], o["image_id"], o["width"], o["height"], "0" * 64])))
        image = ET.SubElement(root, "image", id=str(cvat), name=o["image_id"], width=str(o["width"]), height=str(o["height"]))
        for name, lo, hi in ev.REGIONS:
            skeleton = ET.SubElement(image, "skeleton", label=name)
            for sid in reversed(range(lo, hi)):
                p = o["points"][sid]
                coords = "0,0" if p["x"] is None else f"{p['x']},{p['y']}"
                ET.SubElement(skeleton, "points", label=str(sid), points=coords,
                              outside=str(int(p["visibility"] == "outside")), occluded=str(int(p["visibility"] == "occluded")))
    return ET.tostring(root), stream.getvalue().encode()


class ShapeConversionTests(unittest.TestCase):
    def setUp(self):
        self.objects = [gold_object(101), gold_object(103)]
        self.xml, self.mapping = sources(self.objects)

    def convert(self, xml=None, mapping=None):
        return gx.convert(xml or self.xml, mapping or self.mapping, "SYN01", [101, 103], "r3", "synthetic-driver")

    def test_ids_coordinates_visibility_and_revision_preserved_despite_point_order(self):
        converted = self.convert()
        self.assertEqual(ev.index_objects(converted), ev.index_objects(self.objects))
        self.assertEqual(converted[0]["source_annotation_revision"], "r3")
        self.assertEqual(converted[0]["points"][48]["source_xml"]["points"], "0,0")
        self.assertIsNone(converted[0]["points"][48]["x"])

    def test_xml_image_order_does_not_choose_frame(self):
        root = ET.fromstring(self.xml)
        image = root.find("image")
        root.remove(image)
        root.append(image)
        self.assertEqual(self.convert(ET.tostring(root)), self.convert())

    def test_duplicate_id_wrong_group_missing_point_and_missing_frame_rejected(self):
        for edit in (lambda r: r.find("image/skeleton/points").set("label", "49"),
                     lambda r: r.find("image/skeleton").remove(r.find("image/skeleton/points")),
                     lambda r: r.remove(r.find("image"))):
            root = ET.fromstring(self.xml)
            edit(root)
            with self.assertRaises(ValueError):
                self.convert(ET.tostring(root))

    def test_mapping_wrong_local_index_dimensions_and_frame_refused(self):
        for field, value in (("cvat_frame_index", "7"), ("width", "900"), ("original_frame", "102")):
            rows = list(csv.DictReader(io.StringIO(self.mapping.decode())))
            rows[0][field] = value
            s = io.StringIO()
            w = csv.DictWriter(s, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
            with self.assertRaises(ValueError):
                self.convert(mapping=s.getvalue().encode())

    def test_nonfinite_out_of_bounds_and_missing_visibility_refused(self):
        for edit in (lambda p: p.set("points", "nan,3"), lambda p: p.set("points", "1000,3"),
                     lambda p: p.attrib.pop("outside")):
            root = ET.fromstring(self.xml)
            edit(root.find("image/skeleton/points"))
            with self.assertRaises(ValueError):
                self.convert(ET.tostring(root))

    def test_parent_outside_flags_and_unusable_coordinates_retained(self):
        root = ET.fromstring(self.xml)
        s = root.find("image/skeleton")
        s.set("outside", "1")
        s.find("points").set("points", "-123,9000")
        converted = self.convert(ET.tostring(root))
        self.assertTrue(all(p["x"] is None and p["visibility"] == "outside" for p in converted[0]["points"][:5]))
        self.assertEqual(converted[0]["points"][4]["source_xml"]["points"], "-123,9000")


class XmlReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "fixture"
        self.path = fixture(self.root)
        self.manifest = json.loads(self.path.read_bytes())
        objects = json.loads((self.root / "gold.synthetic.json").read_bytes())[1:]
        xml, mapping = sources(objects)
        (self.root / "source.xml").write_bytes(xml)
        (self.root / "gold.mapping.csv").write_bytes(mapping)
        rows = list(csv.DictReader(io.StringIO(mapping.decode())))
        write_json(self.root / "source.manifest.json", {"fixture_only": True, "sequence_id": "SYN01", "guideline": "VF50-BP1",
                   "revision": "r3", "status": "pending_review", "mapping": rows})
        self.output = self.root / "gold-xml"
        self.request = gx.prepare(self.root / "source.xml", self.root / "gold.mapping.csv", self.root / "source.manifest.json",
                                  "SYN01", [101, 103], "r3", "fixture-author", "fixture-reviewer", self.output,
                                  face_id="synthetic-driver")
        self.entry = {k: self.request[k] for k in ("sequence_id", "original_frames", "source_format", "source_annotation_revision",
                                                  "annotation_revision", "annotator_id", "reviewer_id", "frame_index_kind")}
        self.entry.update(revision="r02", review_status="reviewed", review_request=ref(self.root, self.output / "review_request.json"))
        # Test personas/decisions are exclusively synthetic-fixture evidence.
        self.decision = json.loads((self.output / "decision.PENDING.template.json").read_bytes())
        self.decision.update(decision="reviewed", checked_twice=True, reviewed_at="2026-12-06T10:00:00+07:00")
        self.save_decision()
        self.manifest["gold"].update(files=[self.entry], expected_frame_set=[["SYN01", 101], ["SYN01", 103]])
        self.save()

    def save_decision(self):
        write_json(self.output / "fixture.decision.json", self.decision)
        self.entry["decision"] = ref(self.root, self.output / "fixture.decision.json")

    def save(self):
        write_json(self.path, self.manifest)

    def test_source_r3_passes_as_r3_under_evaluation_batch_r02(self):
        gold, preds, seeds, meta = ev.load_inputs(self.path)
        self.assertEqual([r["nme_micro"] for r in ev.evaluate(gold, preds, seeds)["summary"]], [0, .02, .01])
        self.assertEqual(meta["gold_artifacts"][0]["source_annotation_revision"], "r3")
        self.assertEqual(meta["gold_revision"], "r02")

    def test_wrong_source_revision_refused_before_label_read(self):
        self.entry["source_annotation_revision"] = "r02"
        self.save()
        self.assert_refused_without_labels("source_annotation_revision")

    def assert_refused_without_labels(self, message):
        original, opened = Path.read_bytes, []
        def tracked(path):
            opened.append(path)
            return original(path)
        with patch.object(Path, "read_bytes", tracked), self.assertRaisesRegex(ValueError, message):
            ev.load_inputs(self.path)
        self.assertNotIn(self.output / "xml.xml", opened)
        self.assertNotIn(self.output / "normalized.json", opened)

    def test_pending_or_wrong_request_hash_never_opens_gold(self):
        for edit in ({"decision": "pending_review"}, {"request_sha256": "0" * 64}):
            original = copy.deepcopy(self.decision)
            self.decision.update(edit); self.save_decision(); self.save()
            self.assert_refused_without_labels("review missing/request hash")
            self.decision = original

    def test_changed_request_after_review_invalidates_decision(self):
        self.request["source_annotation_revision"] = "r02"
        write_json(self.output / "review_request.json", self.request)
        self.entry["review_request"] = ref(self.root, self.output / "review_request.json")
        self.save()
        self.assert_refused_without_labels("request hash")

    def test_incomplete_expected_batch_refused(self):
        self.manifest["gold"]["expected_frame_set"].append(["SYN01", 102])
        self.save()
        with self.assertRaisesRegex(ValueError, "gold batch frame set"):
            ev.load_inputs(self.path)

    def test_conversion_or_mapping_tamper_refused_even_if_all_artifacts_resealed(self):
        for kind in ("normalized", "mapping"):
            with self.subTest(kind=kind):
                a = self.request["artifacts"][kind]
                p = self.output / a["file"]
                before = p.read_bytes()
                if kind == "normalized":
                    data = json.loads(before); data[0]["points"][0]["x"] += 1
                    p.write_bytes(gx.json_bytes(data))
                else:
                    p.write_bytes(before.replace(b"0" * 64, b"1" * 64))
                    source_ref = self.request["artifacts"]["source_manifest"]
                    source_path = self.output / source_ref["file"]
                    source = json.loads(source_path.read_bytes())
                    source["mapping"] = list(csv.DictReader(io.StringIO(p.read_text())))
                    source_ref["sha256"] = write_json(source_path, source)
                a["sha256"] = ev.sha256(p.read_bytes())
                write_json(self.output / "review_request.json", self.request)
                self.entry["review_request"] = ref(self.root, self.output / "review_request.json")
                self.decision["request_sha256"] = self.entry["review_request"]["sha256"]
                self.save_decision(); self.save()
                with self.assertRaisesRegex(ValueError, "deterministic XML|mapping image SHA"):
                    ev.load_inputs(self.path)
                p.write_bytes(before); a["sha256"] = ev.sha256(before)

    def test_prepare_never_overwrites_source_or_claims_approval(self):
        template = json.loads((self.output / "decision.PENDING.template.json").read_bytes())
        self.assertEqual(template["decision"], "pending_review")
        self.assertFalse(template["checked_twice"])
        self.assertIsNone(template["reviewed_at"])
        self.assertEqual((self.root / "source.xml").read_bytes(), (self.output / "xml.xml").read_bytes())

    def test_source_manifest_wrong_revision_hash_and_mapping_refused(self):
        path = self.root / "source.manifest.json"
        source = json.loads(path.read_bytes())
        for edit in (lambda m: m.update(revision="r2"), lambda m: m.update(xml_sha256="0" * 64),
                     lambda m: m.update(status="needs_correction"),
                     lambda m: m["mapping"][0].update(original_frame="102")):
            mutated = copy.deepcopy(source); edit(mutated)
            with self.assertRaisesRegex(ValueError, "Source manifest"):
                gx.check_source_manifest(gx.json_bytes(mutated), (self.root / "source.xml").read_bytes(),
                                         (self.root / "gold.mapping.csv").read_bytes(), "SYN01", "r3")


if __name__ == "__main__":
    unittest.main()
