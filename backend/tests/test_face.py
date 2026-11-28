from app.importers import parse_annotations
from app.contracts import Obj,Point
from app.metrics import nme,correction_proxy
import pytest
def face():
    return Obj(schema="vf50",sequence_id="synthetic",frame_index=1,image_id="1.jpg",object_id="f",width=100,height=100,normalizer_px=20,points=[Point(x=i,y=10,visibility="visible") for i in range(50)])
def test_nme():
    g=face();p=g.model_copy(deep=True);p.points[0]=Point(x=20,y=10)
    assert nme(p,g)["nme"]==pytest.approx(1/50)
    p.points[1]=Point(x=None,y=None)
    assert nme(p,g)["coverage"]==pytest.approx(49/50)
def test_missing_gold_scale_and_identity():
    g=face();p=face();g.normalizer_px=None
    with pytest.raises(ValueError):nme(p,g)
    g=face();p.frame_index=2
    with pytest.raises(ValueError):nme(p,g)
def test_outside_and_changes():
    g=face();p=face();p.points[0]=Point(x=None,y=None,visibility="outside")
    assert correction_proxy(g,p,1)["net_changed_points"]==1
    with pytest.raises(ValueError):Point(x=1,y=1,visibility="outside")
def test_normalized_import():
    import json
    body=json.dumps([face().model_dump()])
    assert len(parse_annotations("normalized",body))==1
    with pytest.raises(ValueError):parse_annotations("normalized","bad")
