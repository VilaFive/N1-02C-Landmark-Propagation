import json
import unittest
import numpy as np

from research.tracking.vf50_stgr_v3.correspondence import ImageCorrespondence
from research.tracking.vf50_stgr_v3.session import ImageSession


class SerializationRegression(unittest.TestCase):
    def test_geometry_safe_accepted_candidate_is_json_serializable(self):
        image=np.random.default_rng(9).integers(0,256,(72,96),dtype=np.uint8)
        seed=np.array([[20+i%10*5,18+i//10*7] for i in range(50)],np.float32)
        identity=("s","d",1,"seed","r")
        session=ImageSession(ImageCorrespondence(),image,seed,identity)
        # Exercise the serialization boundary with a controlled safe candidate,
        # not as an assertion of learned localization or recovery quality.
        session.matcher.candidates=lambda image,frame:[[{"xy":p.tolist(),"safe_image":True,
            "uncertainty":{"normalized_entropy":.1},"image_evidence":{"xy":p.tolist()},
            "reference":0,"semantic_id":i}] for i,p in enumerate(seed)]
        m2=seed.copy();m2[7]=np.nan
        output=session.step(image,m2,identity,1)
        self.assertEqual(len(output["accepted"]),1)
        self.assertIs(type(output["accepted"][0]["safe"]),bool)
        json.dumps(output["accepted"],allow_nan=False)
