#!/usr/bin/env python3
"""Setzt eine neue Versionsnummer an alle Skript- und CSS-Verweise,
damit Browser nach einem Update sofort die neuen Dateien laden.
Aufruf vor jedem Commit: python3 tools/version.py"""
import re, time, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
v = time.strftime('%Y%m%d%H%M')
for f in [root / 'index.html', *sorted((root / 'js').glob('*.js'))]:
    s = f.read_text(encoding='utf-8')
    s = re.sub(r'((?:css/app\.css|js/main\.js|\./[a-z]+\.js))(\?v=\d+)?(["\'])', rf'\1?v={v}\3', s)
    f.write_text(s, encoding='utf-8')
print('Version', v)
