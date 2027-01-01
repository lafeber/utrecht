"""Decides what colour the walls are, from what scripts/walls.py saw in the photos.

Usage: python scripts/walls_agree.py <folder of the branch walls> <scripts/data/walls.json>

A building only gets a colour when its photos agree, or when a single photo is very clear.
"""

import glob, json, math, sys
from collections import Counter, defaultdict

import numpy as np

UPRIGHT = 0.3
Y = np.array([0.2126, 0.7152, 0.0722])


def wall_of(part, light, shift):
    """The colour of the wall among the colours in a front: [log light, log r/g, log b/g], and how much of it there is."""
    groups = []
    for share, *rgb in part[1]:
        c = np.maximum(np.array(rgb), 0.002) / np.array(light).mean()
        y = math.log(c @ Y) - shift[0]
        rg, bg = math.log(c[0] / c[1]) - shift[1], math.log(c[2] / c[1]) - shift[2]
        # panes and shadows are dark or blue, leaves are green
        if y < -3.3 or bg > 0.16 or (rg < -0.12 and bg < -0.2):
            continue
        for g in groups:
            if abs(g[2] - rg) < 0.13 and abs(g[3] - bg) < 0.22 and abs(g[1] - y) < 0.9:
                s = g[0] + share
                g[1:] = [(a * g[0] + b * share) / s for a, b in zip(g[1:], (y, rg, bg))]
                g[0] = s
                break
        else:
            groups.append([share, y, rg, bg])
    if not groups:
        return None
    # window frames are often white: brick next to them needs less of the wall to win
    best = max(groups, key=lambda g: g[0] * (1.5 if g[2] > 0.16 else 1))
    return (np.array(best[1:]), best[0]) if best[0] > 0.24 else None


def middle(q, w):
    q, w = np.array(q), np.array(w)
    out = []
    for k in range(q.shape[1]):
        o = np.argsort(q[:, k])
        c = np.cumsum(w[o])
        out.append(q[o[np.searchsorted(c, c[-1] / 2)], k])
    return np.array(out)


def apart(a, b):
    """How different two walls look: 1 is about as much as the same wall may differ between two photos."""
    return math.hypot((a[0] - b[0]) / 0.75, (a[1] - b[1]) / 0.17, (a[2] - b[2]) / 0.3)


def agree(fronts, seen):
    shift = defaultdict(lambda: np.zeros(3))
    for turn in range(6):
        per = defaultdict(list)
        for i, pic, month, ride, far, right, light, top, foot in seen:
            if right < UPRIGHT:
                continue
            got = wall_of(top or foot, light, shift[ride])
            if got:
                part = (top or foot)[0]
                per[fronts[str(i)][0]].append((got[0], got[1] * part * min(1, 12 / far), pic, ride, i))
        mid = {}
        for pand, q in per.items():
            # a second look: leave out what lies far from the middle, such as the house next door
            m = middle([a[0] for a in q], [a[1] for a in q])
            keep = [a for a in q if apart(a[0], m) < 1] or q
            mid[pand] = (middle([a[0] for a in keep], [a[1] for a in keep]), keep, q)
        # every ride has its own camera and weather: what it sees too blue or too light everywhere is its own doing
        off = defaultdict(list)
        for pand, (m, keep, q) in mid.items():
            if len({a[3] for a in q}) > 1:
                for a in q:
                    off[a[3]].append(a[0] - m)
        for ride, d in off.items():
            shift[ride] = shift[ride] + np.median(d, 0) * len(d) / (len(d) + 6)
        every = np.median(np.array([shift[r] for r in off]), 0)
        for ride in off:
            shift[ride] = shift[ride] - every
    out = {}
    for pand, (m, keep, q) in mid.items():
        rides = len({a[3] for a in keep})
        sure = len(keep) >= 2 and len(keep) / len(q) >= 0.6 and (rides > 1 or len(keep) == len(q))
        if not sure and len(q) == 1 and q[0][1] > 0.45:
            sure = True
        out[pand] = (m, sure, len(keep), len(q), rides)
    return out, mid, shift


def load(folder):
    fronts, seen = {}, []
    for p in glob.glob(f"{folder}/**/seen.json", recursive=True):
        d = json.load(open(p))
        fronts |= d["fronts"]
        seen += d["seen"]
    return fronts, seen


if __name__ == "__main__":
    fronts, seen = load(sys.argv[1])
    got, _, _ = agree(fronts, seen)
    print(len(got), "buildings seen,", sum(q[1] for q in got.values()), "sure")
