from app.benchmark import evaluate_dataset
from app.metrics import Obj,Point
import pytest

def obj(id):
    return Obj(schema="wflw98",image_id="test.jpg",object_id=id,points=[Point(x=i,y=0) for i in range(98)])
def test_paired_complete():
    g=obj("1");b=g.model_copy(deep=True);b.points[0]=Point(x=12,y=0)
    s=evaluate_dataset([b],[g],[g],1)["summary"]["wflw98"]
    assert s["complete_pairs"]==1 and s["after_nme"]==0
    assert s["before_nme"]==pytest.approx(1/98)
    assert s["net_change_rate"]==pytest.approx(1/98)
def test_incomplete_not_silent():
    g=[obj("1"),obj("2")];b=[x.model_copy(deep=True) for x in g]
    b[0].points[0]=Point(x=None,y=None)
    r=evaluate_dataset(b,g[:1],g,0)
    assert r["summary"]["wflw98"]["excluded_pairs"]==2
    assert r["summary"]["wflw98"]["proxy_excluded_objects"]==1
    assert r["objects"][1]["after"]["status"]=="missing_object"
def test_identity_duplicate():
    g=obj("1")
    with pytest.raises(ValueError):evaluate_dataset([obj("2")],[g],[g],0)
    with pytest.raises(ValueError):evaluate_dataset([g,g],[g],[g],0)
