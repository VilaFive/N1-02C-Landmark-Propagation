from fastapi.testclient import TestClient
from app.main import app
from app.metrics import Obj,Point,nme,correction_proxy
import pytest

def face():
    return Obj(schema="wflw98",image_id="a.jpg",object_id="1",points=[Point(x=i,y=10) for i in range(98)])
def test_nme_and_missing():
    g=face();p=g.model_copy(deep=True);p.points[0]=Point(x=12,y=10)
    assert nme(p,g)["nme"]==pytest.approx(1/98)
    p.points[1]=Point(x=None,y=None)
    assert nme(p,g)["coverage"]==pytest.approx(97/98)
    assert not nme(p,g)["complete"]
def test_correction_proxy():
    b=face();a=b.model_copy(deep=True)
    a.points[0]=Point(x=2,y=10);a.points[1]=Point(x=None,y=None)
    assert correction_proxy(b,a,1)["net_change_rate"]==pytest.approx(2/98)
    with pytest.raises(ValueError):correction_proxy(b,a,-1)
def test_invalid_gold():
    g=face();g.points[60]=g.points[72]
    with pytest.raises(ValueError):nme(face(),g)
def test_import_wflw_unknown_confidence():
    line=" ".join(["1","2"]*98+["0","0","100","100"]+["0","0","0","0","1","0"]+["face.jpg"])
    c=TestClient(app);r=c.post("/api/import",json={"format":"wflw","text":line})
    assert r.status_code==200
    o=r.json()["objects"][0]
    assert len(o["points"])==98 and o["points"][0]["confidence"] is None and o["occlusion"]
    assert c.get("/api/health").json()["inference"]=="unavailable"
    assert c.post("/api/import",json={"format":"wflw","text":"bad"}).status_code==422
def test_invalid_point():
    with pytest.raises(ValueError):Point(x=None,y=1)
    with pytest.raises(ValueError):Point(x=1,y=2,confidence=2)
