import json, numpy as np
from scipy import stats
import sys
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'stats.json')); bad = 0; n = 0
def chk(name, a, b, tol):
    global bad, n; n += 1
    if not (abs(a-b) <= tol*max(1,abs(b))): bad += 1; print('FAIL', name, a, b)
for c in d['prctile']:
    x = np.array([v for v in c['x'] if v is not None])
    for p, v in c['p']: chk('prctile', v, np.percentile(x, p, method='hazen'), 1e-12)
for c in d['ttest']:
    r = stats.ttest_rel(c['x'], c['y']); chk('t', c['t'], r.statistic, 1e-10); chk('t p', c['p'], r.pvalue, 1e-9)
    ci = r.confidence_interval(0.95); chk('ci lo', c['ci'][0], ci.low, 1e-9); chk('ci hi', c['ci'][1], ci.high, 1e-9)
for c in d['anova']:
    groups = {}
    for v, g in zip(c['v'], c['g']): groups.setdefault(g, []).append(v)
    order = list(dict.fromkeys(c['g'])); assert order == c['order'], 'first-appearance order'
    r = stats.f_oneway(*[groups[g] for g in order]); chk('F', c['F'], r.statistic, 1e-10); chk('anova p', c['p'], r.pvalue, 1e-9)
    tk = stats.tukey_hsd(*[groups[g] for g in order]); ci = tk.confidence_interval(0.95)
    for a, b, lo, est, hi, p in c['tukey']:
        i, j = order.index(a), order.index(b)
        chk('tukey est', est, tk.statistic[i, j], 1e-10); chk('tukey p', p, tk.pvalue[i, j], 2e-5)
        chk('tukey lo', lo, ci.low[i, j], 2e-5); chk('tukey hi', hi, ci.high[i, j], 2e-5)
# R's ptukey algorithm (ported here) is accurate to ~1e-5 at df = 2 and far better from df = 5 up
for q, k, df, v in d['ptukey']: chk('ptukey %s' % [q,k,df], v, stats.studentized_range.cdf(q, k, df), 2e-6 if df >= 5 else 5e-5)
for p, k, df, v in d['qtukey']: chk('qtukey %s' % [p,k,df], v, stats.studentized_range.ppf(p, k, df), 2e-5)
for p, df, v in d['tinv']: chk('tinv', v, stats.t.ppf(p, df), 1e-11)
for x, v in d['normcdf']: chk('normcdf %s' % x, v, stats.norm.cdf(x), 1e-13)

for k, x, v in d['movmean']:
    # MATLAB rule: odd k centered; even k -> [i-k/2, i+k/2-1]; omitnan; shrink at ends
    x = np.array([np.nan if a is None else a for a in x]); kb = (k-1)//2 if k%2 else k//2; kf = (k-1)//2 if k%2 else k//2-1
    ref = [np.nanmean(x[max(0,i-kb):i+kf+1]) if np.any(~np.isnan(x[max(0,i-kb):i+kf+1])) else np.nan for i in range(len(x))]
    for a, b in zip(v, ref): 
        if b is np.nan or (isinstance(b,float) and np.isnan(b)): n+=1; bad += (a is not None)
        else: chk('movmean', a, b, 1e-12)
print(f'{n-bad}/{n} stats checks passed')
sys.exit(1 if bad else 0)
