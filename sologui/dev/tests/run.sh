#!/usr/bin/env bash
# Checks the SoLoGUI web engine and statistics against the MATLAB logic and SciPy.
# Needs: node, python3 with numpy and scipy.   Run from anywhere:  bash sologui/dev/tests/run.sh
set -e
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cd "$here"
echo "1/2 Engine: web engine vs Function_LaserAnalysis.m (Python copy) on generated sessions"
python3 gen_parity.py "$tmp/parity" >/dev/null
node engine-parity.js "$tmp/parity"
echo "2/2 Statistics: web results vs SciPy"
node stats-dump.js "$tmp/stats.json"
python3 -W ignore stats-check.py "$tmp/stats.json"
