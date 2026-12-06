#!/usr/bin/env python3
"""Fails when the iPhone screenshots didn't capture the screens they name (#544).

On Dec 5 2026 every shot in ios-shots was the Events tab under iOS's "Open in "VTeam"?"
prompt: 92 files, 1-2 distinct pictures, and the job was green. A folder must hold about
as many different pictures as it has screens: each shot, minus the status bar (the clock
changes), shrunk to 40x80 in grey and banded, is compared with the rest. Screens that
legitimately look alike (login and register, event and event-discussion) leave room under
the 70% bar. Usage: check-shots.py <ios-shots dir>
"""
import hashlib
import os
import sys

try:
    from PIL import Image
except ImportError:
    os.system(f"{sys.executable} -m pip install --quiet pillow")
    from PIL import Image

MIN_DISTINCT = 0.7


def fingerprint(path: str) -> str:
    im = Image.open(path).convert("L")
    w, h = im.size
    im = im.crop((0, int(h * 0.07), w, h)).resize((40, 80))
    return hashlib.md5(bytes(p // 48 for p in im.tobytes())).hexdigest()


def main(root: str) -> int:
    bad = []
    folders = sorted(d for d in os.listdir(root) if os.path.isdir(os.path.join(root, d)) and not d.startswith("."))
    if not folders:
        print("::error::no screenshot folders")
        return 1
    for d in folders:
        files = sorted(f for f in os.listdir(os.path.join(root, d)) if f.endswith(".png"))
        distinct = {fingerprint(os.path.join(root, d, f)) for f in files}
        ok = len(files) >= 2 and len(distinct) >= MIN_DISTINCT * len(files)
        print(f"{'ok ' if ok else 'BAD'} {d}: {len(files)} shots, {len(distinct)} distinct")
        if not ok:
            bad.append(d)
    if bad:
        print(f"::error::screenshots look alike in {', '.join(bad)}: the screens didn't open (a system prompt or a failed sign-in?)")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "ios-shots"))
