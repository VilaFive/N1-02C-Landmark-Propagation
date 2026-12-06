from app.benchmark import evaluate_dataset
from app.contracts import Obj,Point
import pytest
def obj(i):
    return Obj(schema="vf50",sequence_id="clip",frame_index=i,image_id=f"{i}.jpg",object_id="f",width=100,height=100,normalizer_px=10,points=[Point(x=j,y=0,visibility="visible") for j in range(50)])
def test_paired():
    g=obj(1);b=g.model_copy(deep=True);b.points[0]=Point(x=10,y=0,visibility="visible")
    s=evaluate_dataset([b],[g],[g],1)["summary"]
    assert s["before_nme"]==pytest.approx(1/50)
    assert s["after_nme"]==0
    assert s["net_changed_points_per_frame"]==1
    assert s["actual_points_corrected_per_frame"] is None
    assert s["actual_time_per_sequence"] is None
def test_missing_and_duplicate():
    g=[obj(1),obj(2)]
    s=evaluate_dataset(g,g[:1],g,0)["summary"]
    assert s["excluded_pairs"]==1 and s["proxy_excluded_frames"]==1
    with pytest.raises(ValueError):evaluate_dataset([g[0],g[0]],g,g,0)


def test_independent_evaluator_regressions():
    """Run the stdlib evaluator suite in the existing backend gate, without CI edits."""
    import subprocess
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parents[2]
    run = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", "benchmark/evaluation", "-p", "test_*.py"],
                         cwd=root, capture_output=True, text=True, timeout=180)
    assert run.returncode == 0, run.stdout + run.stderr
