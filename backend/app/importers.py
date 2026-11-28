import json
from .contracts import Obj

def identity(o):
    return (o.schema,o.sequence_id,o.frame_index,o.object_id)

def parse_annotations(fmt,text):
    if fmt!="normalized":raise ValueError("Only normalized VF-50 local annotations supported")
    raw=json.loads(text)
    if not isinstance(raw,list) or len(raw)>5000:raise ValueError("Expected array of at most 5000 objects")
    result=[Obj.model_validate(x) for x in raw]
    keys=[identity(o) for o in result]
    if len(set(keys))!=len(keys):raise ValueError("Duplicate sequence/frame/face identity")
    return result
