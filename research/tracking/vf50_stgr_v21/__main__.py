import argparse
from .data import register,generate
from .phase1 import run
from .experiment import rollout

def main():
    parser=argparse.ArgumentParser(description='Local synthetic V2.1 research; exclusive output folders')
    parser.add_argument('command',choices=['register','generate','phase1','rollout','train','calibrate'])
    parser.add_argument('root');parser.add_argument('--split',default='dev',choices=['train','dev','calibration','locked']);parser.add_argument('--name',default='geometry')
    args=parser.parse_args()
    if args.command=='register':register(args.root)
    elif args.command=='generate':generate(args.root,args.split)
    elif args.command=='phase1':run(args.root)
    elif args.command=='rollout':rollout(args.root,args.split,args.name)
    elif args.command=='train':
        from .neural import train
        train(args.root)
    elif args.command=='calibrate':
        from .calibration import calibrate
        calibrate(args.root)

if __name__=='__main__':main()
