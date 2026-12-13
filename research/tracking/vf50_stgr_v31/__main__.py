import argparse
from pathlib import Path

from . import data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("register", "generate", "cnn-train", "fusion-train", "benchmark", "calibrate", "runtime"))
    parser.add_argument("root", type=Path)
    parser.add_argument("--base", type=Path, default=Path(".local/vf50-stgr-v3-r1"))
    parser.add_argument("--split", choices=("train", "dev"), default="dev")
    args = parser.parse_args()
    if args.action == "register":
        data.register(args.root, args.base)
    elif args.action == "generate":
        data.generate(args.root, args.split)
    elif args.action == "cnn-train":
        from .training import cnn_train
        cnn_train(args.root, args.base)
    elif args.action == "fusion-train":
        from .training import fusion_train
        fusion_train(args.root, args.base)
    elif args.action == "benchmark":
        from .benchmark import benchmark
        benchmark(args.root, args.base)
    elif args.action == "calibrate":
        from .benchmark import calibrate_if_qualified
        calibrate_if_qualified(args.root, args.base)
    elif args.action == "runtime":
        from .runtime import runtime
        runtime(args.root, args.base)


if __name__ == "__main__":
    main()
