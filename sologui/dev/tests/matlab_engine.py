"""Line-for-line Python transliteration of Function_LaserAnalysis.m and the
SoundLoc_TestSuite buildSyntheticSession generator, for parity tests."""
import numpy as np

SOUND_DUR, REACTION_PERIOD = 1.025, 1.750

def read(path):
    rows = []
    for line in open(path):
        line = line.strip()
        if not line: continue
        rows.append([float(x) if x.strip() != '' else np.nan for x in line.split('\t')])
    w = max(len(r) for r in rows)
    return np.array([r + [np.nan]*(w-len(r)) for r in rows])

def analyze(datab):
    OMISSION_WINDOW = SOUND_DUR + REACTION_PERIOD
    timestamps = datab[:, 0]; trigger_by_lick = datab[:, 5]
    soundonset = datab[:, 6]; trial_num = datab[:, 7]; soundAB = datab[:, 8]
    trial_ind = np.where(soundonset == 1)[0]
    tl = trial_ind[(soundAB[trial_ind] == 3) | (soundAB[trial_ind] == 4)]
    tn = trial_ind[(soundAB[trial_ind] == 1) | (soundAB[trial_ind] == 2)]
    def count(idx):
        r = o = 0
        for i in idx:
            nxt = i + 1
            if nxt > datab.shape[0] - 1: continue
            if trial_num[nxt] == trial_num[nxt-1] and trigger_by_lick[nxt] == 1: r += 1
            if trial_num[nxt] != trial_num[nxt-1] or (timestamps[nxt] - timestamps[nxt-1]) > OMISSION_WINDOW: o += 1
        return r, o
    rl, ol = count(tl); rn, on = count(tn)
    dl = len(tl) - ol; dn = len(tn) - on
    accl = (rl / dl) * 100 if dl > 0 else np.nan
    accn = (rn / dn) * 100 if dn > 0 else np.nan
    pl = (ol / max(len(tl), 1)) * 100; pn = (on / max(len(tn), 1)) * 100
    lick_rows = np.nonzero(trigger_by_lick)[0]      # MATLAB find(): NaN counts as nonzero
    lick_rows = lick_rows[lick_rows > 0]
    lr = lick_rows[np.isin(lick_rows - 1, tl)]; nr = lick_rows[np.isin(lick_rows - 1, tn)]
    ml = np.mean(timestamps[lr] - timestamps[lr-1]) if len(lr) else np.nan
    mn = np.mean(timestamps[nr] - timestamps[nr-1]) if len(nr) else np.nan
    return dict(AccuracyLaser=accl, AccuracyNonLaser=accn, OmissionsLaser=ol, OmissionsNonLaser=on,
        LaserReward=rl, NonLaserReward=rn, LaserTrials=len(tl), NonLaserTrials=len(tn),
        oLaserPercent=pl, oNonLaserPercent=pn, LatencyLaser=ml, LatencyNonLaser=mn)

def matlab_round(x):
    return float(np.floor(x + 0.5)) if x >= 0 else -float(np.floor(-x + 0.5))

def build_synthetic(rs, nLaser=60, nNonLaser=60, rewardRateLaser=0.7, rewardRateNonLaser=0.7,
                    omissionRateLaser=0.05, omissionRateNonLaser=0.05, fixedLatencyLaser=None, laserSoundType=3):
    nL, nNL = nLaser, nNonLaser; nTotal = nL + nNL
    stypes = np.array([laserSoundType]*nL + [1]*nNL)
    stypes = stypes[rs.permutation(nTotal)]
    isLaser = stypes == laserSoundType
    reward = np.zeros(nTotal, bool); omission = np.zeros(nTotal, bool)
    l = np.where(isLaser)[0]; nl = np.where(~isLaser)[0]
    nLom = int(matlab_round(nL*omissionRateLaser)); nLrew = int(min(matlab_round((nL-nLom)*rewardRateLaser), nL-nLom))
    omission[l[:nLom]] = True; reward[l[nLom:nLom+nLrew]] = True
    nNLom = int(matlab_round(nNL*omissionRateNonLaser)); nNLrew = int(min(matlab_round((nNL-nNLom)*rewardRateNonLaser), nNL-nNLom))
    omission[nl[:nNLom]] = True; reward[nl[nNLom:nNLom+nNLrew]] = True
    rows = []; t = 0.0; trialNum = 0; SD, RP, NC = SOUND_DUR, REACTION_PERIOD, 13
    for k in range(nTotal):
        trialNum += 1; st = stypes[k]; t = t + 2.0 + rs.rand()*0.5; onset = t
        r0 = [0.0]*NC; r0[0]=t; r0[6]=1; r0[7]=trialNum; r0[8]=st; r0[9]=1; rows.append(r0)
        if omission[k]:
            t = t + 0.1; trialNum += 1
            r1 = [0.0]*NC; r1[0]=t; r1[6]=1; r1[7]=trialNum; r1[9]=1; rows.append(r1)
        elif reward[k]:
            if fixedLatencyLaser is not None and isLaser[k]: lick = onset + fixedLatencyLaser
            else:
                lick = onset + 0.1 + rs.rand()*1.5; lick = min(lick, onset + SD + RP - 0.01)
            t = lick; r1 = [0.0]*NC; r1[0]=t; r1[5]=1; r1[7]=trialNum; r1[8]=st; rows.append(r1)
        else:
            t = onset + SD + RP - 0.5; r1 = [0.0]*NC; r1[0]=t; r1[7]=trialNum; r1[8]=st; rows.append(r1)
    return np.array(rows), dict(nLaser=nL, nNonLaser=nNL, nLrew=nLrew, nNLrew=nNLrew, nLom=nLom, nNLom=nNLom)

def write(path, data):
    with open(path, 'w') as f:
        for r in data:
            f.write('\t'.join(repr(float(v)) if not float(v).is_integer() else str(int(v)) if not np.isnan(v) else 'NaN' for v in r) + '\n')
