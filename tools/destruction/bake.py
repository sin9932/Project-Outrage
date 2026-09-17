"""Portable subprocess wrapper: records actual Blender exit status instead of PowerShell stderr status."""
import argparse,json,os,shutil,subprocess,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
KINDS=('hq','factory','barracks','refinery','radar','repair','power','turret')
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--kind',default='all')
    ap.add_argument('--blender',default=os.getenv('BLENDER_BIN') or shutil.which('blender') or
       r'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe')
    ap.add_argument('--frames',type=int)
    ap.add_argument('--speed',type=float,default=2.8)
    args=ap.parse_args()
    kinds=KINDS if args.kind=='all' else args.kind.split(',')
    assert all(k in KINDS for k in kinds)
    log=ROOT/'test-results'/('destruction-'+args.kind.replace(',','-')+'-runner.log')
    log.parent.mkdir(parents=True,exist_ok=True)
    cmd=[args.blender,'--background','--factory-startup','--python-exit-code','2',
         '--python',str(ROOT/'tools/blender/bake_destruction.py'),'--','--kind',args.kind,
         '--speed',str(args.speed)]
    if args.frames: cmd+=['--frames',str(args.frames)]
    began=time.time()
    with log.open('w',encoding='utf-8') as output:
        result=subprocess.run(cmd,cwd=ROOT,stdout=output,stderr=subprocess.STDOUT,
          env=dict(os.environ,PYTHONUTF8='1'),check=False)
    text=log.read_text(encoding='utf-8',errors='replace')
    missing=[k for k in kinds if '[destruction] '+k+' DONE ' not in text]
    status={'exitCode':result.returncode,'missingKinds':missing,'seconds':round(time.time()-began,2),'log':str(log)}
    (log.with_suffix('.status.json')).write_text(json.dumps(status,indent=2))
    print(json.dumps(status),flush=True)
    sys.exit(result.returncode or (3 if missing else 0))
if __name__=='__main__':main()
