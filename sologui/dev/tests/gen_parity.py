import json, os, numpy as np
from matlab_engine import *
import sys
out = sys.argv[1] if len(sys.argv) > 1 else 'parity'; os.makedirs(out, exist_ok=True)
rs = np.random.RandomState(7)
cases = {}
def add(name, data, meta=None):
    p = os.path.join(out, name); write(p, data)
    cases[name] = dict(expected={k:(None if (isinstance(v,float) and np.isnan(v)) else float(v)) for k,v in analyze(read(p)).items()}, meta=meta)
d,m = build_synthetic(rs, nLaser=40,nNonLaser=40,rewardRateLaser=1,rewardRateNonLaser=1,omissionRateLaser=0,omissionRateNonLaser=0); add('G01', d, m)
d,m = build_synthetic(rs, nLaser=80,nNonLaser=80,rewardRateLaser=.5,rewardRateNonLaser=.5,omissionRateLaser=0,omissionRateNonLaser=0); add('G02', d, m)
d,m = build_synthetic(rs, nLaser=120,nNonLaser=120,rewardRateLaser=.25,rewardRateNonLaser=.25,omissionRateLaser=.1,omissionRateNonLaser=.1); add('G03', d, m)
d,m = build_synthetic(rs, nLaser=5,nNonLaser=5,rewardRateLaser=1,rewardRateNonLaser=1,omissionRateLaser=0,omissionRateNonLaser=0,fixedLatencyLaser=0.3); add('G04', d, m)
d,m = build_synthetic(rs, nLaser=60,nNonLaser=60,rewardRateLaser=.7,rewardRateNonLaser=.65,omissionRateLaser=.05,omissionRateNonLaser=.08); add('G05', d, m)
for st in (3,4):
    d,m = build_synthetic(rs, nLaser=30,nNonLaser=30,rewardRateLaser=1,rewardRateNonLaser=0,omissionRateLaser=0,omissionRateNonLaser=0,laserSoundType=st); add('G06_%d'%st, d, m)
d,m = build_synthetic(rs, nLaser=0,nNonLaser=60,rewardRateLaser=0,rewardRateNonLaser=.75,omissionRateLaser=0,omissionRateNonLaser=0); add('B01', d, m)
d,m = build_synthetic(rs, nLaser=60,nNonLaser=0,rewardRateLaser=.8,rewardRateNonLaser=0,omissionRateLaser=0,omissionRateNonLaser=0); add('B02', d, m)
d,m = build_synthetic(rs, nLaser=20,nNonLaser=20,rewardRateLaser=0,rewardRateNonLaser=0,omissionRateLaser=1,omissionRateNonLaser=1); add('B03', d, m)
n=200; d=np.zeros((n,13)); d[:,0]=np.cumsum(0.01+0.02*rs.rand(n)); d[:,1]=(rs.rand(n)>.7); d[:,2]=(rs.rand(n)>.7); add('B04', d)
d,m = build_synthetic(rs, nLaser=1,nNonLaser=1,rewardRateLaser=1,rewardRateNonLaser=1,omissionRateLaser=0,omissionRateNonLaser=0); add('B05', d, m)
thr = SOUND_DUR+REACTION_PERIOD; rows=[]; t=0; tn=0
def mk(t,ll,rl,lw,rw,tbl,soundT,trialN):
    r=[0.0]*13; vals=[t,ll,rl,lw,rw,tbl,soundT,trialN,soundT]; r[:9]=vals; return r
for k in range(10):
    tn+=1; t+=2.0; rows.append(mk(t,0,0,0,0,0,1,tn)); 
    # makeRow puts soundT in col 7 AND col 9; the test passes soundT=1 for onset rows -> col9=1?? replicate exactly
for_b06=[]; t=0; tn=0
for k in range(10):
    tn+=1; t+=2.0; for_b06.append(mk(t,0,0,0,0,0,1,tn)); for_b06[-1][8]=3  # MATLAB: makeRow(t,0,0,0,0,0,1,trialN,3) -> varargin ignored, col9=soundT=1
    t+=thr; for_b06.append(mk(t,0,0,0,0,1,0,tn))
    t+=0.5; for_b06.append(mk(t,0,0,0,0,0,1,tn+1))
add('B06_intended', np.array(for_b06))
lit=[]; t=0; tn=0
for k in range(10):
    tn+=1; t+=2.0; lit.append(mk(t,0,0,0,0,0,1,tn))
    t+=thr; lit.append(mk(t,0,0,0,0,1,0,tn))
    t+=0.5; lit.append(mk(t,0,0,0,0,0,1,tn+1))
add('B06_literal', np.array(lit))
d,m = build_synthetic(rs, nLaser=10,nNonLaser=10,rewardRateLaser=1,rewardRateNonLaser=1,omissionRateLaser=0,omissionRateNonLaser=0); d[:,0]=np.nan; add('B09', d, m)
d,m = build_synthetic(rs, nLaser=2000,nNonLaser=2000,rewardRateLaser=.75,rewardRateNonLaser=.73,omissionRateLaser=.05,omissionRateNonLaser=.06); add('B10', d, m)
# Random stress: random configs plus random junk rows, NaNs, odd sound types
for k in range(150):
    d,m = build_synthetic(rs, nLaser=int(rs.randint(0,150)), nNonLaser=int(rs.randint(0,150)), rewardRateLaser=rs.rand(), rewardRateNonLaser=rs.rand(),
        omissionRateLaser=rs.rand()*0.4, omissionRateNonLaser=rs.rand()*0.4, laserSoundType=int(rs.choice([3,4])))
    if len(d) < 2: continue
    if k % 3 == 0:  # sprinkle noise: random trigger flips, NaNs, sound types 0/2/4
        idx = rs.randint(0, len(d), size=max(1,len(d)//20)); d[idx,5] = rs.choice([0,1,np.nan], size=len(idx))
        idx = rs.randint(0, len(d), size=max(1,len(d)//30)); d[idx,8] = rs.choice([0,2,4], size=len(idx))
        idx = rs.randint(0, len(d), size=max(1,len(d)//40)); d[idx,6] = rs.choice([0,1], size=len(idx))
    add('R%03d'%k, d, m)
json.dump(cases, open(os.path.join(out,'expected.json'),'w'), indent=0)
print(len(cases), 'cases')
