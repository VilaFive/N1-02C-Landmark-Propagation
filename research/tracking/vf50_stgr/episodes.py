"""Episode analyzer v2: ended episodes are accumulated, never reset out of totals."""
from __future__ import annotations

from collections import defaultdict


def analyze_episodes(records):
    groups=defaultdict(list)
    for r in records:
        required=("sequence","driver","generation","semantic_id","frame","lost")
        if any(k not in r for k in required) or not 0 <= r["semantic_id"] < 50 or not isinstance(r["lost"],bool):
            raise ValueError("Malformed episode record")
        groups[tuple(r[k] for k in ("sequence","driver","generation","semantic_id"))].append(r)
    episodes=[]
    first_loss=carried_loss=0
    for key,rows in groups.items():
        rows=sorted(rows,key=lambda r:r["frame"])
        if len({r["frame"] for r in rows}) != len(rows):
            raise ValueError("Duplicate frame/identity")
        active=None; previous=None
        for row in rows:
            if previous is not None and row["frame"] != previous+1 and active:
                active["end_reason"]="gap"
                episodes.append(active); active=None
            if row.get("seed_outside",False):
                if active:
                    active["end_reason"]="seed-outside"; episodes.append(active); active=None
            elif row["lost"]:
                if active is None:
                    first_loss+=1
                    active={"identity":key,"start":row["frame"],"last_lost":row["frame"],"carried":0,"recovered":False}
                else:
                    carried_loss+=1; active["carried"]+=1; active["last_lost"]=row["frame"]
            elif active:
                active.update(recovered=True,recovery_frame=row["frame"],end_reason="recovered")
                episodes.append(active); active=None
            previous=row["frame"]
        if active:
            active["end_reason"]="segment-end"; episodes.append(active)
    return {"revision":"episodes-v2", "first_loss":first_loss,"carried_loss":carried_loss,
            "recovered_episodes":sum(e["recovered"] for e in episodes),
            "unrecovered_episodes":sum(not e["recovered"] for e in episodes),"episodes":episodes}
