import json
from .qc import Obj, Point, COCO_NAMES

MAX_OBJECTS=5000
def parse_annotations(fmt, text):
    result=[]
    if fmt=="wflw":
        for row,line in enumerate(text.splitlines(),1):
            if not line.strip(): continue
            fields=line.split(maxsplit=206)
            if len(fields)!=207:
                raise ValueError(f"WFLW line {row}: expected 207 fields")
            xy=list(map(float,fields[:196]))
            x1,y1,x2,y2=map(float,fields[196:200])
            attrs=list(map(int,fields[200:206]))
            if any(a not in (0,1) for a in attrs):
                raise ValueError(f"WFLW line {row}: attributes must be binary")
            result.append(Obj(schema="wflw98",image_id=fields[206],object_id=str(row),
                              bbox=(x1,y1,x2-x1,y2-y1),occlusion=bool(attrs[4]),
                              points=[Point(x=xy[i],y=xy[i+1]) for i in range(0,196,2)]))
    elif fmt=="coco":
        data=json.loads(text)
        images={x["id"]:x for x in data["images"]}
        categories={x["id"]:x for x in data["categories"] if x.get("name")=="person"}
        for cat in categories.values():
            if cat.get("keypoints")!=COCO_NAMES:
                raise ValueError("Unsupported COCO keypoint order")
        if not categories: raise ValueError("No COCO person category")
        for a in data["annotations"]:
            if a["category_id"] not in categories or a.get("iscrowd",0): continue
            image=images[a["image_id"]]
            raw=a["keypoints"]
            if len(raw)%3: raise ValueError(f"COCO {a['id']}: malformed triples")
            result.append(Obj(schema="coco17",image_id=image["file_name"],object_id=str(a["id"]),
                width=image["width"],height=image["height"],bbox=a.get("bbox"),
                declared_count=a.get("num_keypoints"),
                points=[Point(x=raw[i],y=raw[i+1],v=raw[i+2]) for i in range(0,len(raw),3)]))
    elif fmt=="normalized":
        raw=json.loads(text)
        if not isinstance(raw,list): raise ValueError("Expected array of normalized objects")
        result=[Obj.model_validate(o) for o in raw]
    else: raise ValueError("Unsupported format")
    if len(result)>MAX_OBJECTS: raise ValueError("At most 5000 objects per batch")
    identities=[(o.image_id,o.object_id) for o in result]
    if len(set(identities))!=len(identities): raise ValueError("Duplicate object identity")
    # JSON responses cannot contain NaN/Infinity. Reject malformed input at boundary.
    import math
    for o in result:
        if any(not math.isfinite(p.x) or not math.isfinite(p.y) for p in o.points) or (o.bbox and not all(map(math.isfinite,o.bbox))):
            raise ValueError(f"Non-finite coordinates: {o.object_id}")
    return result
