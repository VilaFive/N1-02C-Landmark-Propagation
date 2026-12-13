import argparse
from .data import register, generate

parser=argparse.ArgumentParser(description="Synthetic pixel correspondence research; no locked/real-data access")
parser.add_argument("command",choices=["register","generate","phase-a","train","benchmark"])
parser.add_argument("root")
parser.add_argument("--split",choices=["train","dev","calibration"])
args=parser.parse_args()
if args.command=="register":register(args.root)
elif args.command=="generate":
    if args.split is None:parser.error("--split required")
    generate(args.root,args.split)
elif args.command=="phase-a":
    from .oracle import phase_a
    phase_a(args.root)
elif args.command=="train":
    from .train import train
    train(args.root)
else:
    from .benchmark import benchmark
    benchmark(args.root)
