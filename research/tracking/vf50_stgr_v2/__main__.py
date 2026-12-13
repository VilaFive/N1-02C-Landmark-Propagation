"""Offline commands; output directories are exclusive and never overwrite runs."""
import argparse
from pathlib import Path

from .dataset import register, generate
from .experiments import collect
from .model import train, calibrate_and_freeze, export
from .evaluate import evaluate
from .demo import prepare


def main():
    p=argparse.ArgumentParser(__doc__)
    p.add_argument("command",choices=["register","generate","collect","train","freeze","export","evaluate","demo"])
    p.add_argument("root",type=Path); p.add_argument("--split",choices=["train","dev","calibration","locked"],default="dev")
    a=p.parse_args()
    if a.command=="register": register(a.root)
    elif a.command=="generate": generate(a.root,a.split)
    elif a.command=="collect": collect(a.root,a.split)
    elif a.command=="train": train(a.root)
    elif a.command=="freeze": calibrate_and_freeze(a.root)
    elif a.command=="export": export(a.root)
    elif a.command=="evaluate": evaluate(a.root)
    elif a.command=="demo": prepare(a.root)


if __name__=="__main__": main()
