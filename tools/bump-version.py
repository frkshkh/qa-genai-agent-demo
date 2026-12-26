#!/usr/bin/env python3
"""Publish a new build number so every visitor gets the fresh pages.

Run after any change, before committing:  python3 tools/bump-version.py
- version.json gets the next number (each page checks it on load and reloads once if it is newer)
- every ?v=N in the pages and README, and each page's <meta name="build">, get the same number
"""
import json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ['index.html', 'autopilot.html', 'live/index.html', 'case-study/index.html', 'README.md',
         'classic/index.html', 'classic/live/index.html', 'classic/case-study/index.html']

vf = ROOT / 'version.json'
v = json.loads(vf.read_text())['v'] + 1 if vf.exists() else 1
vf.write_text(json.dumps({'v': v}) + '\n')
for name in FILES:
    p = ROOT / name
    if not p.exists():
        continue
    s = p.read_text()
    s = re.sub(r'\?v=\d+', f'?v={v}', s)
    s = re.sub(r'<meta name="build" content="\d+"', f'<meta name="build" content="{v}"', s)
    p.write_text(s)
print(f'build {v}')
