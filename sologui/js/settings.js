// =========================================================
// SoLoGUI web: every setting you might want to change lives here.
// The numbers match the MATLAB code (Function_LaserAnalysis.m,
// SoundLocalizationGUI.m) so both versions give the same results.
// Loaded first; every other file reads these from window.SoLo.
// =========================================================
(function (S) {
  "use strict";

  S.BRAND = {
    app: "SoLoGUI",
    long: "Sound Localization Analysis",
    author: "Raphael Talusan",
    authorUrl: "https://rtalusan13.github.io/",
    repo: "https://github.com/rtalusan13/SoLoGUI",
  };

  // Raw LabVIEW columns, counted from 1 like MATLAB and the SoLoGUI README.
  // If your rig writes channels in a different order, change the numbers here.
  S.COLUMNS = {
    timestamp: 1,      // seconds since session start
    leftLick: 2,
    rightLick: 3,
    leftWater: 4,
    rightWater: 5,
    triggerByLick: 6,  // water given because the animal licked (reward)
    soundOnset: 7,     // 1 = a trial starts on this row
    trialNum: 8,       // counts up by 1 each trial
    soundType: 9,      // 1 or 2 = non-laser, 3 or 4 = laser
    iti: 10,
    freeWater: 11,
    mistakeLeft: 12,
    mistakeRight: 13,
  };
  S.MIN_COLUMNS = 9;   // the analysis needs columns 1 to 9

  // Which sound-type codes (column 9) belong to each trial group.
  S.GROUPS = { laser: [3, 4], nonLaser: [1, 2] };

  // Timing, in seconds. A trial with no lick inside sound + reaction time is an omission.
  S.TIMING = { soundDur: 1.025, reactionPeriod: 1.75 };

  // Sessions further than this many IQRs outside the middle half are flagged as outliers.
  S.IQR_MULTIPLIER = 1.5;

  // The 12 numbers computed for every session, in the MATLAB column order (Excel columns C to N).
  S.METRIC_FIELDS = [
    "AccuracyLaser", "AccuracyNonLaser",
    "OmissionsLaser", "OmissionsNonLaser",
    "LaserReward", "NonLaserReward",
    "LaserTrials", "NonLaserTrials",
    "oLaserPercent", "oNonLaserPercent",
    "LatencyLaser", "LatencyNonLaser",
  ];
  // Every column of the results table, in order (Excel columns A to Q, plus the source file).
  S.FIELDS = ["ID", "Date", ...S.METRIC_FIELDS, "Angle", "Power", "Visualize", "File"];

  // Labels for the metrics people pick from menus. group decides the color (laser blue, non-laser orange).
  S.METRICS = {
    AccuracyLaser:    { label: "Accuracy, laser",       short: "Acc (L)",  unit: "%", digits: 1, group: "laser" },
    AccuracyNonLaser: { label: "Accuracy, non-laser",   short: "Acc (NL)", unit: "%", digits: 1, group: "nonlaser" },
    LatencyLaser:     { label: "Latency, laser",        short: "Lat (L)",  unit: "s", digits: 3, group: "laser" },
    LatencyNonLaser:  { label: "Latency, non-laser",    short: "Lat (NL)", unit: "s", digits: 3, group: "nonlaser" },
    oLaserPercent:    { label: "Omissions, laser",      short: "Om (L)",   unit: "%", digits: 1, group: "laser" },
    oNonLaserPercent: { label: "Omissions, non-laser",  short: "Om (NL)",  unit: "%", digits: 1, group: "nonlaser" },
    DeltaAccuracy:    { label: "Accuracy difference (laser minus non-laser)", short: "Δ Acc", unit: "%", digits: 1, group: "delta" },
  };
  S.TREND_METRICS = ["AccuracyLaser", "AccuracyNonLaser", "LatencyLaser", "LatencyNonLaser", "oLaserPercent", "oNonLaserPercent"];
  S.MANIFOLD_METRICS = ["AccuracyLaser", "AccuracyNonLaser", "LatencyLaser", "LatencyNonLaser", "DeltaAccuracy"];

  // Trial Replay: which raw columns are drawn, top to bottom.
  S.CHANNELS = [
    { col: 2, label: "Left lick" },
    { col: 3, label: "Right lick" },
    { col: 4, label: "Left water" },
    { col: 5, label: "Right water" },
    { col: 6, label: "Lick → reward" },
    { col: 7, label: "Trial start" },
  ];
  S.REPLAY = { speeds: [0.25, 0.5, 1, 2, 5], frameSeconds: 0.05, frames: 500 };

  // Where the last results table is kept in this browser (raw files are never stored).
  S.STORAGE_KEY = "sologui:v1:snapshot";
})(window.SoLo = window.SoLo || {});
