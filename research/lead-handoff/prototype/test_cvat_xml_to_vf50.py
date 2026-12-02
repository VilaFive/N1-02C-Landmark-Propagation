"""Synthetic CVAT XML round-trip tests for the converter (no real labels)."""
import json
import tempfile
import unittest
from pathlib import Path

from cvat_xml_to_vf50 import GROUPS, convert


def xml(points, track=False, mirror=False, drop=None, outside_parent=None):
    s = ['<annotations><version>1.1</version>', '<image id="0" name="frame_003930.png" width="1280" height="720">']
    for g, ids in GROUPS.items():
        s.append(f'<skeleton label="{g}" source="manual" z_order="0"' + (' outside="1"' if g == outside_parent else '') + '>')
        for i in ids:
            if i == drop:
                continue
            x, y = points[i]
            if mirror:
                x = 1280 - x
            s.append(f'<points label="{i}" source="manual" outside="{1 if i == 3 else 0}" occluded="{1 if i == 40 else 0}" points="{x:.2f},{y:.2f}"></points>')
        s.append('</skeleton>')
    s.append('</image><image id="1" name="frame_003960.png" width="1280" height="720"></image>')
    if track:
        s.append('<track id="0" label="mattrai"></track>')
    s.append('</annotations>')
    return "".join(s)


PTS = {i: (500 + (300 - i * 5 if 14 <= i <= 21 else i * 3 if 22 <= i <= 29 else i * 4), 300 + i) for i in range(50)}
MAP = "sequence_id,cvat_frame_index,original_frame,filename,png_sha256,width,height\nS01,0,3930,frame_003930.png,x,1280,720\nS01,1,3960,frame_003960.png,x,1280,720\n"


class ConvertTest(unittest.TestCase):
    def run_conv(self, body):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "a.xml").write_text(body); (Path(d) / "m.csv").write_text(MAP)
            return convert(Path(d) / "a.xml", Path(d) / "m.csv", "S01", "pending_review")

    def test_roundtrip_states_and_original_frame(self):
        objs, empty = self.run_conv(xml(PTS))
        self.assertEqual(len(objs), 1); self.assertEqual(empty, ["frame_003960.png"])
        o = objs[0]
        self.assertEqual(o["frame_index"], 3930); self.assertEqual(len(o["points"]), 50)
        self.assertEqual(o["points"][3], {"x": None, "y": None, "visibility": "outside"})
        self.assertEqual(o["points"][40]["visibility"], "occluded"); self.assertEqual(o["review_status"], "pending_review")

    def test_fail_closed(self):
        for body, msg in [(xml(PTS, track=True), "track"), (xml(PTS, mirror=True), "orientation"), (xml(PTS, drop=7), "missing")]:
            with self.assertRaisesRegex(ValueError, msg):
                self.run_conv(body)

    def test_parent_outside_makes_all_points_outside(self):
        objs, _ = self.run_conv(xml(PTS, outside_parent="moingoai"))
        self.assertTrue(all(objs[0]["points"][i]["visibility"] == "outside" for i in GROUPS["moingoai"]))


if __name__ == "__main__":
    unittest.main()
