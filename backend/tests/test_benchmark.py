from app.benchmark import evaluate_dataset
from app.qc import Obj,Point
import pytest

def obj(id):
    return Obj(schema="coco17",image_id="test.jpg",object_id=id,bbox=(0,0,100,100),
               points=[Point(x=10+i,y=20+i,v=2) for i in range(17)])
def test_paired_complete():
    gold=obj("1"); before=gold.model_copy(deep=True); before.points[0].x+=10
    result=evaluate_dataset([before],[gold],[gold])
    s=result["summary"]["coco17"]
    assert s["complete_pairs"]==1 and s["after_nme"]==0
    assert s["before_nme"]==pytest.approx(0.1/17)
def test_incomplete_not_silent():
    gold=[obj("1"),obj("2")]; before=[x.model_copy(deep=True) for x in gold]
    before[0].points[0].v=0
    r=evaluate_dataset(before,gold[:1],gold)
    s=r["summary"]["coco17"]
    assert s["excluded_pairs"]==2 and s["before_nme"] is None
    assert r["objects"][1]["after"]["status"]=="missing_object"
def test_identity_and_duplicate():
    g=obj("1")
    with pytest.raises(ValueError): evaluate_dataset([obj("2")],[g],[g])
    with pytest.raises(ValueError): evaluate_dataset([g,g],[g],[g])
