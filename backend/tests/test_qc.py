from fastapi.testclient import TestClient
from app.main import app
from app.qc import Obj,Point,check,nme,COCO_NAMES
import pytest

def pose():
    return Obj(schema="coco17",image_id="a.jpg",object_id="1",width=200,height=200,bbox=(0,0,100,100),
               declared_count=17,points=[Point(x=i+10,y=2*i+20,v=2) for i in range(17)])
def codes(o): return {i["code"] for i in check(o)}
def test_count_and_visibility():
    o=pose(); o.points.pop(); o.points[0].v=None
    assert {"POINT_COUNT","VISIBILITY","DECLARED_COUNT"}<=codes(o)
def test_unlabeled_and_bounds():
    o=pose(); o.points[0].v=0; o.points[1].x=300
    assert {"UNLABELED_COORD","OUTSIDE_IMAGE"}<=codes(o)
def test_duplicate():
    o=pose(); o.points[1]=o.points[0].model_copy()
    assert "COINCIDENT" in codes(o)
def test_ratio():
    o=pose(); o.points[5]=Point(x=10,y=10,v=2); o.points[7]=Point(x=11,y=10,v=2)
    o.points[6]=Point(x=50,y=10,v=2); o.points[8]=Point(x=100,y=10,v=2)
    assert "LIMB_RATIO" in codes(o)
def test_swap_warning():
    o=pose()
    for i,x,y in [(5,10,10),(6,100,10),(7,100,20),(8,10,20)]:
        o.points[i]=Point(x=x,y=y,v=2)
    assert any(i["code"]=="POSSIBLE_SWAP" and i["severity"]=="warning" for i in check(o))
def test_nme_and_coverage():
    g=pose(); p=g.model_copy(deep=True); p.points[0].x+=10
    assert nme(p,g)["nme"]==pytest.approx(0.1/17)
    p.points[0].v=0
    result=nme(p,g)
    assert result["coverage"]==pytest.approx(16/17) and not result["complete"]
def test_nme_identity():
    p=pose(); g=pose(); p.object_id="other"
    with pytest.raises(ValueError): nme(p,g)
def test_wflw_import():
    line=" ".join(["1","2"]*98+["0","0","100","100"]+["0","0","0","0","1","0"]+["face.jpg"])
    c=TestClient(app); res=c.post("/api/import",json={"format":"wflw","text":line})
    assert res.status_code==200
    o=res.json()["objects"][0]
    assert len(o["points"])==98 and o["points"][0]["v"] is None and o["occlusion"]
    assert "OCCLUSION_REVIEW" in codes(Obj.model_validate(o))
def test_coco_import_and_qc():
    import json
    c=TestClient(app); data={"images":[{"id":1,"file_name":"a.jpg","width":200,"height":200}],
      "categories":[{"id":1,"name":"person","keypoints":COCO_NAMES}],
      "annotations":[{"id":1,"image_id":1,"category_id":1,"num_keypoints":17,"bbox":[0,0,100,100],
                      "keypoints":[v for p in pose().points for v in (p.x,p.y,p.v)]}]}
    r=c.post("/api/import",json={"format":"coco","text":json.dumps(data)})
    assert r.status_code==200
    q=c.post("/api/qc",json=r.json())
    assert q.status_code==200 and q.json()["objects_checked"]==1
def test_invalid_input():
    c=TestClient(app)
    assert c.post("/api/import",json={"format":"wflw","text":"bad"}).status_code==422
    assert c.post("/api/import",json={"format":"coco","text":"null"}).status_code==422
