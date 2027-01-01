"""Decides what colour the walls are, from the straightened photos that scripts/walls.py made.

Usage: python scripts/walls_agree.py <folder of the branch walls, its walls.tar files unpacked in p/> <scripts/data/walls.json>

A building only gets a colour when its photos agree, or when a single photo is very clear.
"""

import glob, json, math, sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

UPRIGHT = 0.3
PX = 16  # pixels to the metre
Y = np.array([0.0722, 0.7152, 0.2126])  # blue, green, red
LIN = np.array([(i / 255 / 12.92) if i / 255 < 0.04045 else ((i / 255 + 0.055) / 1.055) ** 2.4 for i in range(256)])


def parts(path, H):
    """The things a wall may be made of, in one photo: [share, log light, log r/g, log b/g], the light still as the camera saw it."""
    pic = cv2.imread(path)
    h, w = pic.shape[:2]
    # above the shops, without the cornice and the edges, where the house next door begins
    top, low = (0.5, 3.4) if H > 5.8 else (0.3, 0.6)
    a, b, m = int(top * PX), h - int(low * PX), max(2, w // 9)
    there = cv2.erode((pic.max(2) > 10).astype(np.uint8), np.ones((3, 3)))[a:b, m : w - m] > 0
    pic = pic[a:b, m : w - m]
    if there.size < 400 or there.mean() < 0.25:
        return None
    lab = cv2.cvtColor(cv2.bilateralFilter(pic, 5, 30, 3), cv2.COLOR_BGR2LAB).astype(np.float32)
    lab[..., 0] *= 0.5
    q = lab[there]
    cv2.setRNGSeed(1)
    k = min(6, len(q))
    _, label, _ = cv2.kmeans(q, k, None, (3, 30, 0.4), 2, cv2.KMEANS_PP_CENTERS)
    which = np.full(there.shape, -1)
    which[there] = label.ravel()
    lin = LIN[pic]
    # nearly every house here has white window frames: they tell how much light there was, and of what colour
    shine = (lin @ Y)[there]
    bright = np.maximum(np.median(lin[there][shine >= np.percentile(shine, 95)], 0), 0.002)
    white = [math.log(bright @ Y), math.log(bright[2] / bright[1]), math.log(bright[0] / bright[1])]
    out = []
    for j in range(k):
        mine = (which == j).astype(np.uint8)
        if mine.sum() < 20:
            continue
        # frames, cornices and glazing bars are thin; a wall has room around it
        broad = cv2.morphologyEx(mine, cv2.MORPH_OPEN, np.ones((5, 5)))
        c = np.maximum(np.median(lin[mine > 0], 0), 0.0015)
        share = (0.3 * mine.sum() + 0.7 * broad.sum()) / there.sum()
        out.append([share, math.log(c @ Y), math.log(c[2] / c[1]), math.log(c[0] / c[1])])
    return [float(there.mean()), out, white]


def wall_of(found, shift):
    """The wall among those parts, and how much of it there is."""
    groups = []
    for share, y, rg, bg in sorted(found[1], reverse=True):
        y, rg, bg = y - shift[0], rg - shift[1], bg - shift[2]
        # panes and shadows are dark or blue, leaves are green
        if y < -3.6 or bg > 0.14 or (rg < -0.1 and bg < -0.25):
            continue
        for g in groups:
            # one brick in sun and in shade: lighter, but of the same hue
            if abs(g[2] - rg) < 0.14 and abs(g[3] - bg) < 0.24 and abs(g[1] - y) < 1.0:
                s = g[0] + share
                g[1:] = [(a * g[0] + b * share) / s for a, b in zip(g[1:], (y, rg, bg))]
                g[0] = s
                break
        else:
            groups.append([share, y, rg, bg])
    if not groups:
        return None
    # a brick wall with white frames and bays is still a brick wall
    best = max(groups, key=lambda g: g[0] * (1.8 if g[2] > 0.17 else 1))
    return (np.array(best[1:]), best[0]) if best[0] > 0.16 else None


def middle(q, w):
    q, w = np.array(q), np.array(w)
    out = []
    for k in range(q.shape[1]):
        o = np.argsort(q[:, k])
        c = np.cumsum(w[o])
        out.append(q[o[np.searchsorted(c, c[-1] / 2)], k])
    return np.array(out)


def apart(a, b):
    """How different two walls look: 1 is about as much as one wall may differ between two photos."""
    return math.hypot((a[0] - b[0]) / 0.8, (a[1] - b[1]) / 0.17, (a[2] - b[2]) / 0.3)


def agree(fronts, seen):
    """seen: [front, photo, ride, distance, parts]"""
    shift = defaultdict(lambda: np.zeros(3))
    # to begin with every ride gets the same light: what it sees on average
    lights = defaultdict(list)
    for i, pic, ride, far, found in seen:
        lights[ride].append(sum(p[0] * p[1] for p in found[1]) / sum(p[0] for p in found[1]))
    for ride, l in lights.items():
        shift[ride][0] = np.median(l) + 1.6
    for turn in range(12):
        per = defaultdict(list)
        for i, pic, ride, far, found in seen:
            got = wall_of(found, shift[ride])
            if got:
                per[fronts[str(i)][0]].append((got[0], got[1] * found[0] * min(1, 12 / far), pic, ride, i))
        mid = {}
        for pand, q in per.items():
            m = middle([a[0] for a in q], [a[1] for a in q])
            # a second look: leave out what lies far from the middle, such as the house next door
            keep = [a for a in q if apart(a[0], m) < 1] or q
            mid[pand] = (middle([a[0] for a in keep], [a[1] for a in keep]), keep, q)
        # every ride has its own camera and weather: what it sees too blue or too light everywhere is its own doing
        off = defaultdict(list)
        for pand, (m, keep, q) in mid.items():
            if len({a[3] for a in q}) > 1:
                for a in q:
                    off[a[3]].append(a[0] - m)
        for ride, d in off.items():
            shift[ride] = shift[ride] + 0.7 * np.median(d, 0) * len(d) / (len(d) + 5)
    # and together they should see the average wall as it is
    got = {}
    for pand, (m, keep, q) in mid.items():
        rides, n = len({a[3] for a in keep}), len(keep)
        sure = n >= 2 and n / len(q) >= 0.6 and max(apart(a[0], m) for a in keep) < 1
        if len(q) == 1:
            sure = q[0][1] > 0.4
        got[pand] = (m, sure, n, len(q), rides)
    return got, mid, shift


def look(job):
    return parts(*job)


def load(folder):
    fronts, seen = {}, []
    for p in sorted(glob.glob(f"{folder}/part-*/seen.json")):
        d = json.load(open(p))
        fronts |= d["fronts"]
        seen += [s for s in d["seen"] if s[5] >= UPRIGHT]
    with ProcessPoolExecutor() as pool:
        found = list(pool.map(look, [(f"{folder}/p/{s[0]}_{s[1]}.webp", fronts[str(s[0])][6]) for s in seen], chunksize=64))
    return fronts, [[s[0], s[1], s[3], s[4], f] for s, f in zip(seen, found) if f]


if __name__ == "__main__":
    fronts, seen = load(sys.argv[1])
    got, _, _ = agree(fronts, seen)
    print(len(got), "buildings seen,", sum(q[1] for q in got.values()), "sure")
