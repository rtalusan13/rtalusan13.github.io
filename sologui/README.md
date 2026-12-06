# SoLoGUI web

The Sound Localization Analysis GUI from [rtalusan13/SoLoGUI](https://github.com/rtalusan13/SoLoGUI) (MATLAB), rebuilt to run in any browser at `/sologui/`. It reads raw LabVIEW session files, computes accuracy, omissions and first-lick latency for laser and non-laser trials, and shows the same six views as the MATLAB app. Files are analyzed on the visitor's computer; nothing is uploaded.

Open `/sologui/?demo` to start with the synthetic demo data loaded. The Projects page links there.

The folder is self-contained: it also works when you open `index.html` straight from disk, or when it is copied into another repo (see "Two copies" below). Open fixes for both the web and MATLAB versions are in `dev/CHECKLIST.md`.

## Checklist: try it

- [ ] Start the local preview: `python3 dev/serve.py` from the website folder (or double-click `dev/preview.command`), then open `http://localhost:8000/sologui/`. Outside the website, double-click `index.html`, or run `python3 -m http.server` in this folder and open `http://localhost:8000/`.
- [ ] Click **Try the demo data**. 48 simulated sessions from 4 made-up animals load. They are labeled "Synthetic" and are never saved.
- [ ] Open **Data & export**, click **Choose files…** and pick the five files in `sologui/examples/labview_copy/`. They replace the demo and are analyzed one by one.
- [ ] Load `sologui/examples/angle-power-example.csv` the same way. Angle and Power fill in, and **3D Manifold** can draw a surface.
- [ ] Load your real `Batch_Analysis_Results.xlsx`. The Angle, Power and Visualize columns come through as Excel last computed them.
- [ ] Reload the page. Your results table comes back (raw files don't; load them again to use Trial Replay).

## Checklist: use it on real data

- [ ] Name raw files `MMDDYYYY-HHMMSS-AnimalID` with no extension, as LabVIEW writes them. Other names still work: the ID becomes the folder name and the date the file's modified date.
- [ ] Load a whole `labview_copy` folder with **Choose a folder…** or by dropping it on the page.
- [ ] Add laser angle and power on **Sessions** (type into the columns), or with **Download the Angle & Power sheet**, fill it in Excel, and load it back. IDs like `1029R` match session `1029`.
- [ ] Switch off bad sessions with **Include** on **Sessions**. Sessions with 0 % or missing accuracy start switched off, like the Excel `Visualize` formula.
- [ ] Use the filter bar to pick an animal, angle, power or date range. Every view, test and export uses the same filtered sessions.
- [ ] Export from **Data & export**: Excel (All Sessions + Animal Summary sheets), CSV, or a `.json` snapshot you can load later. **Report** prints a one-page summary or saves it as a PDF.
- [ ] On a shared lab computer, untick **Keep a copy in this browser** or press **Clear data** when you're done.

## Where things are

Scripts load in this order (see `index.html`). Each file starts with a comment saying what it does.

| File | What it does | MATLAB counterpart |
|---|---|---|
| `js/settings.js` | Column numbers, trial groups, timing (2.775 s window), metric labels, replay speed. **Edit here if your rig's columns differ.** | `Function_LaserAnalysis.m` lines 33–38 |
| `js/stats.js` | Means, SD, `prctile`, `movmean`, IQR outliers, paired t-test, one-way ANOVA, Tukey-Kramer, box plots, `griddata` | Statistics and Machine Learning Toolbox |
| `js/engine.js` | Reads a raw file, parses the file name, computes the 12 session metrics | `Function_LaserAnalysis.m` |
| `js/demo.js` | Builds the synthetic demo sessions (seeded, so the same every time) | `SoundLoc_TestSuite.m` generator |
| `js/xlsx.js` | Reads and writes .xlsx and .csv without a library | `readtable` / `writetable` |
| `js/core.js` | Shared state, filters, browser snapshot, status bar, notices | `DataController`, `applyFilter` |
| `js/charts.js` | The SVG chart kit: legends, hover and keyboard readout, data tables | `uiaxes` |
| `js/import.js` | Loading files of every kind, the demo, exports | `Batch_Processing.m`, `RunSoundLoc.m`, `UpdateSnapshotFromExcel.m` |
| `js/dashboard.js` … `js/replay.js` | The six views | Tabs 1–6 of `SoundLocalizationGUI.m` |
| `js/report.js` | One-page report (print or PDF) | `exportPDF` |
| `js/data.js`, `js/about.js` | Data & export page, About page | Load / Re-Sync / Export buttons |
| `js/app.js` | Page routing, filter bar, drag-and-drop, restoring last visit | `buildUI`, constructor |
| `css/app.css` | All styles: light and dark themes, chart colors, small screens, printing | `Colors`, `Geo` |
| `examples/` | Five synthetic raw files and an Angle & Power sheet to test with | |
| `dev/` | Checks (`dev/tests/`) and the fix list (`dev/CHECKLIST.md`). Not published on the website | `SoundLoc_TestSuite.m` |

To add a view: write `js/myview.js` with `S.views.myview = { mount, render }` (copy `trends.js`), add a `<section id="view-myview">`, a nav link and the script tag in `index.html`, and its name in `ROUTES` in `app.js`.

## Checks

Run these before committing a change to the code (from this folder, or with the path from anywhere):

```bash
bash dev/tests/run.sh                                         # needs Node, and Python with numpy + scipy
node dev/tests/browser.js ../Batch_Analysis_Results.xlsx      # needs: npm install playwright && npx playwright install chromium
```

- **Engine** (`run.sh`, part 1): a line-by-line Python copy of `Function_LaserAnalysis.m` and the MATLAB test suite's session generator produce 166 files (the golden and boundary cases plus random ones). The web engine must give the same 12 numbers for every file (2,018 checks).
- **Statistics** (`run.sh`, part 2): t-tests, ANOVA, Tukey-Kramer, the studentized range, `prctile` and `movmean` against SciPy and NumPy (1,167 checks).
- **Browser** (`browser.js`): serves the folder itself and clicks through every view in Chromium. It covers the demo, the example files, the Angle & Power sheet, reloads, odd files (UTF-16, decimal commas, semicolons, damaged or very large timestamps), Excel/CSV/snapshot round trips, the keyboard chart readout, clearing data and opening from `file://`. The spreadsheet argument is optional; with it, the real results are loaded and tested too.

## Two copies: the website and the SoLoGUI repo

This folder is the source. It is published by the website as `/sologui/`. To keep a copy with the MATLAB code:

1. Copy the whole `sologui/` folder into the SoLoGUI repo as `web/` (replace the old `web/` completely, so deleted files don't linger).
2. In the SoLoGUI repo, the paths still work: the checks find `../js` relative to themselves, and the byline logo (`../assets/logo.png`, a website file) falls back to the initials "RT".
3. Commit both repos. Edit only the website copy, then copy again; editing both is how they drift apart.

The website's deploy skips `sologui/dev/` and README files, so the checks and the fix list stay out of the public site.

## Where it differs from the MATLAB GUI (on purpose)

- **Hide excluded sessions** applies to every view. In MATLAB, `Visualize = false` sessions were hidden on the Dashboard only, so the t-test and ANOVA still counted them.
- The 3D surface uses linear interpolation (MATLAB tried natural-neighbor first). Both pass through the measured points.
- Trial Replay labels each lane with its own channel (the MATLAB labels were shifted one row, so "Timestamp" sat on the left-lick lane).
- The IQR report draws one chart per measure instead of putting % and seconds on one axis.
- The color maps are a single-hue blue scale (and blue–gray–red for the laser-minus-non-laser difference) instead of `parula`/`jet`, so they stay readable for color-blind viewers and in print.
- `.mat` snapshots can't be read in a browser; load the `.xlsx` instead (same table), or save a `.json` snapshot here.
- Raw files may also be comma-, semicolon- or space-separated, use decimal commas, or be saved as UTF-16; MATLAB's `readtable` handles most of these too.

## Things found in the MATLAB code while porting

Each of these is an item in `dev/CHECKLIST.md`, with where to fix it and how to tell it's done.

- **A late lick can count as a reward and an omission at once.** If the row after a trial start is the same trial with `trigger_by_lick == 1` but comes more than 2.775 s later, both counters go up, and accuracy can pass 100 %. It doesn't happen in the current data (LabVIEW only rewards inside the window), and the web version keeps the same rule so results match.
- **Test B-06 can't pass as written.** `makeRow(t,0,0,0,0,0,1,trialN,3)` puts the 3 into `varargin`, which is ignored, so column 9 becomes 1 (non-laser) and `OmissionsLaser` is 0, not 10. Even with laser rows, a lick exactly at 2.775 s is only "late" when floating-point rounding makes the gap slightly larger, which happened for 3 of 10 trials.
- `Function_LaserAnalysis.m` reports 0 % omissions for a session with no trials of a kind; the test suite's `runLaserAnalysisEngine` reports NaN. The web version follows `Function_LaserAnalysis.m`.
