"""Frozen candidate generator with independently verified context acceptance."""
from ..vf50_stgr_v32.matching import FaceMatcher as FrozenMatcher
from ..vf50_stgr_v32.data import CONFIG


def contextual_safe(e):
    c = CONFIG["candidate"]
    base = bool(e["finite"] and e["similarity"] >= c["minimum_similarity"] and e["cycle_px"] <= c["maximum_cycle"])
    global_safe = e["global_margin"] >= c["conditional_margin"] and e["global_entropy"] <= c["maximum_entropy"]
    verified = (e.get("association_verified", False) and e.get("presence_verified", False)
                and e.get("context_frame") == e.get("frame") and e.get("reference") == 0)
    explained = (verified and e["competitor_excluded"] and e["conditional_margin"] >= c["conditional_margin"]
                 and e["conditional_entropy"] <= c["maximum_entropy"] and e["contour"]["compatible"])
    return bool(base and (global_safe or explained))


class FaceMatcher(FrozenMatcher):
    verified_context = False

    def begin(self, image, frame):
        self.verified_context = False
        return super().begin(image, frame)

    def evidence(self, xy, masks=None, expected=None):
        rows = super().evidence(xy, masks, expected)
        for row in rows:
            for e in row:
                e.update(association_verified=self.verified_context, presence_verified=self.verified_context,
                         context_frame=self.frame if self.verified_context else None)
        return rows

    def face_candidates(self, hypothesis, face_id):
        self.verified_context = bool(hypothesis.get("independently_verified", False))
        rows = super().face_candidates(hypothesis, face_id)
        for row in rows:
            for c in row:
                c["safe_image"] = contextual_safe(c["image_evidence"])
        self.verified_context = False
        return rows
