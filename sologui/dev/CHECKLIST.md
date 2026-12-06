# SoLoGUI fix list (MATLAB + web)

Open items for the whole project: the MATLAB code in the SoLoGUI repo and the web version in this folder. Keep this file with the code. In the SoLoGUI repo, it lives at `web/dev/CHECKLIST.md`; you can also copy it to the repo root.

**How to hand an item to an AI:** give it this file, the item number, and the files listed under *Where*. Ask for one item at a time and a diff, not a rewrite. An item is finished only when its *Done when* line is true. Tick the box and add the date.

Line numbers refer to the SoLoGUI repo as of December 2026 and may drift. Search for the quoted code if they don't match.

---

## A. Check first (needs things only you have)

- [ ] **A1. Check the web engine on real raw files.** This matters most: the web parser was written from the README's column table and the test suite's synthetic files, not from a real LabVIEW file.
  *How:* load 3 to 5 files from `labview_copy/` on the web Data page. Then load `Batch_Analysis_Results.xlsx` in another tab and compare the same ID and date row by row.
  *Done when:* all 12 metric columns match to at least 9 decimals. If they don't, send the AI the first 5 lines of a raw file (`head -5 <file>`) plus this item. Likely causes: a header line, a different separator, or extra columns.

- [ ] **A2. Test in Safari and Firefox.** Only Chrome has been tested.
  *How:* in each browser, load the demo, load the .xlsx, export Excel, print the report, and turn the 3D view.
  *Done when:* everything works, or each problem is written down here as a new item.

- [ ] **A3. Run the MATLAB test suite once and record what fails.**
  *How:* run `results = runtests('SoundLoc_TestSuite'); table(results)`.
  *Done when:* the failures are listed here. Expect at least B-06 (see B4).

- [ ] **A4. Ask your PI whether the lab data may stay public.**
  *Where:* the repo holds `Batch_Analysis_Results.xlsx` (246 real sessions), `Batch_Analysis_Results_Snapshot.mat` and `SoundLoc_Report.pdf`.
  *Done when:* you have a yes, or the files are removed from the repo and from its git history (removing them in a new commit isn't enough).

## B. MATLAB code (SoLoGUI repo)

- [ ] **B1. Excluded sessions still count in statistics, trends and the manifold.**
  *Where:* `SoundLocalizationGUI.m`. `renderDashboard` drops `Visualize = false` rows (around line 1080: `visStr = string(T.Visualize)`), but `applyFilter` (line 1001) doesn't, so every other tab uses them.
  *Why it matters:* the poster says the GUI only uses rows where Visualize is TRUE.
  *Fix:* in `applyFilter`, drop the `Visualize = false` rows before `app.DC.FilteredTable = T` (line 1032). Optionally add a "Hide excluded sessions" checkbox. Then remove the extra filter from `renderDashboard`.
  *Done when:* the paired t-test reports n = 230 on the current spreadsheet (the web version already does), and the rows with accuracy 0 no longer appear in the Statistics tab.

- [ ] **B2. A late rewarded lick counts as a reward and an omission at once.**
  *Where:* `Function_LaserAnalysis.m`, `countRewardsAndOmissions` (lines 139 and 146). The same logic is copied in `SoundLocalizationGUI.m` `runLaserAnalysis` (line 871) and `SoundLoc_TestSuite.m` `runLaserAnalysisEngine`.
  *Problem:* when the next row is the same trial, has `trigger_by_lick == 1`, and comes more than 2.775 s after the start, both counters go up, and accuracy = reward / (trials − omissions) can exceed 100%. The current data never does this, because LabVIEW only rewards inside the window.
  *Fix:* decide with your PI which it is. If it's an omission, count the reward only when there is no omission: `if sameTrialNum && animalLicked && ~(trialNumberChanged || timeExceeded)`.
  *Done when:* a new test with a rewarded lick at 3.0 s counts exactly one of the two, and accuracy never exceeds 100%. Mirror the change in C1.

- [ ] **B3. Three copies of the analysis engine, and the tests check the wrong one.**
  *Where:* `Function_LaserAnalysis.m`; `SoundLocalizationGUI.m` `runLaserAnalysis` (line 871, used by the Regenerate button at line 834); and `runLaserAnalysisEngine` at the bottom of `SoundLoc_TestSuite.m`.
  *Problem:* the test suite calls its own copy, so `Function_LaserAnalysis.m` (what Batch_Processing uses) is never tested. The copies also differ: with zero trials of a kind, omission % is 0 in `Function_LaserAnalysis.m` but NaN in the test copy, and only the test copy drops NaN latencies.
  *Fix:* delete the GUI and test copies and call `Function_LaserAnalysis` everywhere. Pick one rule for the zero-trial case and keep the NaN guard.
  *Done when:* `grep -n "trial_ind_laser\|tid_laser" *.m` finds only `Function_LaserAnalysis.m`, and A3's tests pass against it.

- [ ] **B4. Test B-06 can't pass as written.**
  *Where:* `SoundLoc_TestSuite.m`, `test_B06_BoundaryReactionWindow` (around line 244) and `makeRow` (around line 761).
  *Problem:* `makeRow(t,0,0,0,0,0,1,trialN,3)` puts the 3 into `varargin`, which is ignored, so column 9 gets `soundT = 1` (non-laser) and `OmissionsLaser` is 0, not 10. Even with laser rows, a lick at exactly 2.775 s counts as late only when floating-point rounding happens to make the gap larger (3 of 10 trials when checked).
  *Fix:* give `makeRow` a separate sound-type argument. Test both sides of the boundary explicitly, with 2.775 − 0.001 s (on time) and 2.775 + 0.001 s (late).
  *Done when:* B-06 passes for the right reason.

- [ ] **B5. Trial Replay lane labels are off by one.**
  *Where:* `SoundLocalizationGUI.m` lines 726–728: `yticks(app.ReplayAxes, 1:7)` with 'Timestamp' as the first label, while the channels are drawn at y = 1..6.
  *Fix:* `yticks(app.ReplayAxes, 1:6)` and the six labels `{'Left Lick','Right Lick','Left Water','Right Water','Lick→Reward','Trial Start'}`.
  *Done when:* left-lick events sit on the "Left Lick" row.

- [ ] **B6. Outlier highlights pile up in the Raw table.**
  *Where:* `populateRawTable`, line 1194: `addStyle` runs on every filter, and old styles are never removed.
  *Fix:* call `removeStyle(app.RawTable)` before `addStyle`.
  *Done when:* changing filters never leaves a highlighted row that isn't an outlier.

- [ ] **B7. The Trend tab's ±SEM band and legend go stale.**
  *Where:* `renderTrend`, lines 1252–1272. After the first draw, only the two lines get new data; the `fill` (SEM band) and the "Moving Avg (n=…)" label don't.
  *Fix:* `cla` and redraw each time, or also update the patch vertices and `DisplayName`.
  *Done when:* switching animal or smoothing moves the band and updates the legend.

- [ ] **B8. The paired t-test treats sessions as independent.**
  *Where:* `runPairedTtest` (ttest at line 1424); the same in the web version's `js/statistics.js`.
  *Problem:* 230 sessions from 11 animal IDs aren't 230 independent samples, so p-values come out too small (pseudo-replication).
  *Fix:* add a per-animal option that averages laser and non-laser accuracy per animal and then runs `ttest` across animals, or fit `fitlme(tbl, 'Accuracy ~ Laser + (1|ID)')`. Report n = animals.
  *Done when:* the Statistics tab offers the per-animal test, and its write-up says which one was used.

- [ ] **B9. Setup_Global_Paths.m has no effect.**
  *Where:* `Setup_Global_Paths.m` saves `soundloc_paths.mat`, but no file ever loads it (`grep soundloc_paths *.m`). `Batch_Processing.m` `findDataFolder` only looks next to the script and in `pwd`.
  *Fix:* have `findDataFolder` (in `Batch_Processing.m` and `RunSoundLoc.m`) load `soundloc_paths.mat` first when it exists. Also note in the README that `savepath` can fail without admin rights.
  *Done when:* after running `Setup_Global_Paths.m` once, `Batch_Processing.m` finds the data from any working folder.

- [ ] **B10. Small fixes:**
  - [ ] `exportExcel` (line 1823) divides the SEM by `sqrt(height(sub))` (all rows) instead of the number of non-NaN values. The web export copies this on purpose; change both.
  - [ ] `RunSoundLoc.m` line 115: `catch` hides the reason a file failed. Use `catch ME` and print `ME.message`, like `Batch_Processing.m` does.
  - [ ] `FILE_DIRECTORY_MANIFESTO.m` lists `pairedplot_soundlocalization.m` and `Labview_Laser_analysis.m`, which aren't in the repo. Add them or remove the entries. It also says the column map comes from `Labview_Laser_analysis.m`.
  - [ ] `README.md` says "Load Snapshot", but the button is "Load New Snapshot". `DevGuide.md` says the nav icons are emoji, but the code uses "> Dashboard" text.

## C. Web version (this folder)

- [ ] **C1. Mirror B2 (and B3's zero-trial decision) in the web engine.**
  *Where:* `js/engine.js` `count()`, `dev/tests/matlab_engine.py` (the Python copy used by the checks), and the README section "Things found in the MATLAB code".
  *Done when:* `bash dev/tests/run.sh` passes with the new rule on both sides.

- [ ] **C2. Mirror B8 (a per-animal t-test) in the web version.**
  *Where:* `js/statistics.js`, add a test to `TESTS`; `js/stats.js` already has `pairedTTest`.
  *Done when:* the new choice shows n = animals, and `dev/tests/stats-check.py` compares it with SciPy.

- [ ] **C3. Optional: natural-neighbor surface.** MATLAB's `griddata(...,'natural')` is smoother than the web version's linear surface (`js/stats.js` `griddataLinear`). Both pass through the measured points.
  *Done when:* the surface matches MATLAB within 1% at the grid points for the current data.

- [ ] **C4. Optional: keep raw files between visits for Trial Replay.**
  *Where:* `js/core.js` (state.raws), using IndexedDB.
  *Mind:* this stores lab data in the browser; keep it behind the "Keep a copy" switch.

- [ ] **C5. Optional: a faster Sessions table for very large datasets.** It draws every row; fine up to a few thousand sessions.

- [ ] **C6. The demo's left/right sides are a guess.** `js/demo.js` assumes sound types 1 and 3 play on the left. This only affects which lick lanes the demo fills in Trial Replay. Fix it if the rig says otherwise.

- [ ] **C7. Rewrite the About text in your own words.** `js/about.js` "What it does" and "Made by" are drafts.

## D. Portfolio text

- [ ] **D1. The Projects entry doesn't match the code or the poster.**
  *Where:* `content/projects.md` in the website repo. It says SoLoGUI does "SNR threshold testing" with a framework that "sweeps signal-to-noise thresholds", across "16 subjects". The code and the poster describe laser vs non-laser trials with angle and power; there is no SNR sweep in the repo, and the spreadsheet has 11 animal IDs with data (fewer animals if IDs like 950 and 950L are the same mouse).
  *Done when:* the text describes what the code does, or the SNR work is added to the repo. An interviewer who clicks "Try it in your browser" will see laser vs non-laser analysis.

## E. Keeping the two copies together

- [ ] **E1. One source, one copy.** Edit in `website/sologui/`, which is the published one. Copy the whole folder to `SoLoGUI/web/` and commit both. Copy the entire folder, not single files, so nothing goes out of sync.
- [ ] **E2. Optional: link the repo README to the live version** (`https://rtalusan13.github.io/sologui/?demo`).
- [ ] **E3. Before each commit:** run `bash dev/tests/run.sh` (needs Python with numpy and scipy). If you changed the app, also run `node dev/tests/browser.js path/to/Batch_Analysis_Results.xlsx` (needs `npm install playwright` once).
