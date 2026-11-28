import json
from .metrics import Obj, Point

MAX_OBJECTS=5000
def parse_annotations(fmt,text):
    result=[]
    if fmt=="wflw":
        for row,line in enumerate(text.splitlines(),1):
            if not line.strip(): continue
            fields=line.split(maxsplit=206)
            if len(fields)!=207: raise ValueError(f"WFLW line {row}: expected 207 fields")
            xy=list(map(float,fields[:196]))
            x1,y1,x2,y2=map(float,fields[196:200])
            attrs=list(map(int,fields[200:206]))
            if any(a not in (0,1) for a in attrs): raise ValueError("WFLW attributes must be binary")
            result.append(Obj(schema="wflw98",image_id=fields[206],object_id=str(row),
                bbox=(x1,y1,x2-x1,y2-y1),occlusion=bool(attrs[4]),
                points=[Point(x=xy[i],y=xy[i+1]) for i in range(0,196,2)]))
    elif fmt=="normalized":
        raw=json.loads(text)
        if not isinstance(raw,list): raise ValueError("Expected array")
        result=[Obj.model_validate(o) for o in raw]
    else: raise ValueError("Unsupported face format")
    if len(result)>MAX_OBJECTS: raise ValueError("At most 5000 objects per batch")
    ids=[(o.image_id,o.object_id) for o in result]
    if len(set(ids))!=len(ids): raise ValueError("Duplicate identity")
    return result
