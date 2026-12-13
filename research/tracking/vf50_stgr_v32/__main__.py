import argparse

from .data import generate, register

p = argparse.ArgumentParser(description="Synthetic identity research; no calibration/holdout API")
p.add_argument("action", choices=("register", "generate", "train", "benchmark"))
p.add_argument("root")
p.add_argument("--split", choices=("train", "dev"))
p.add_argument("--v3", default=".local/vf50-stgr-v3-r1/training/model.pt")
p.add_argument("--v31", default=".local/vf50-stgr-v31-r1/cnn-training/model.pt")
a = p.parse_args()
if a.action == "register":
    register(a.root, a.v3, a.v31)
elif a.action == "generate":
    if a.split is None:
        p.error("--split is required")
    generate(a.root, a.split)
elif a.action == "train":
    from .training import train
    train(a.root, a.v31)
else:
    from .benchmark import benchmark
    benchmark(a.root, a.v3, a.v31)
