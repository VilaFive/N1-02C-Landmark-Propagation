"""Instrumentation only. Callers supply real measured events; no inferred savings."""
from dataclasses import dataclass, asdict
from ..vf50_stgr.common import canonical_hash

OPERATIONS=("place","drag","visibility","reseed","add_skeleton","delete_skeleton","confirm","exception_review","apply","save")
TIMES=("human_active","review_seconds","algorithm_wait","apply_seconds","save_seconds")


@dataclass(frozen=True)
class Event:
    session: str
    mode: str
    kind: str
    value: float
    seed: bool = False


class PilotLog:
    def __init__(self):
        self.events=[]

    def append(self,event):
        if event.mode not in ("manual","assisted") or event.kind not in (*OPERATIONS,*TIMES) or event.value<0:
            raise ValueError("Invalid measured pilot event")
        if event.kind in OPERATIONS and (not isinstance(event.value,int) or isinstance(event.value,bool)):
            raise ValueError("Operations must be measured integer counts")
        self.events.append(event)

    def summary(self,*,independent_qc=False,matched_scope=False,include_seed=True):
        rows=[e for e in self.events if include_seed or not e.seed]
        if not rows:
            return {"status":"NOT_MEASURED","manual_operation_reduction":None,"human_active_time_reduction":None,"end_to_end_time_reduction":None}
        if not independent_qc or not matched_scope:
            return {"status":"BLOCKED_QC_OR_UNMATCHED_SCOPE","event_hash":canonical_hash([asdict(e) for e in rows])}
        def reduction(kinds):
            totals={m:sum(e.value for e in rows if e.mode==m and e.kind in kinds) for m in ("manual","assisted")}
            return 1-totals["assisted"]/totals["manual"] if totals["manual"] else None
        return {"status":"MEASURED_USER_SUPPLIED_EVENTS","include_seed":include_seed,
            "manual_operation_reduction":reduction(OPERATIONS),"human_active_time_reduction":reduction(("human_active",)),
            # human_active already includes review; do not double count review.
            "end_to_end_time_reduction":reduction(("human_active","algorithm_wait")),
            "event_hash":canonical_hash([asdict(e) for e in rows])}
