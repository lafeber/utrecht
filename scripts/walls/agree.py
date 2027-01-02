"""Step 4: decides what colour the walls are, from the straightened photos that scripts/walls/cut.py made.

Usage: python scripts/walls/agree.py <folder of the branch walls, its walls.tar unpacked in p/> <scripts/data/walls.json>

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
    """The wall among those parts next to the white of its frames, and how much of it there is."""
    shift = shift + np.array(found[2])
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
    """What the photos say together: for every building [colour, sure, photos that agree, photos, rides that agree]."""
    shift = defaultdict(lambda: np.zeros(3))
    for turn in range(15):
        per = defaultdict(list)
        for i, pic, ride, far, found, (pano, wrong, _, loose) in seen:
            if wrong > 0.15 or loose > 5:
                continue
            got = wall_of(found, shift[ride])
            if got:
                trust = got[1] * found[0] * min(1, 14 / far) * (1.5 if pano else 1) / (1 + 8 * wrong + loose / 3)
                clear = got[1] > 0.45 and found[0] > 0.5 and wrong < 0.08 and loose < 2.5 and far < 20
                per[fronts[str(i)][0]].append((got[0], trust, pic, ride, i, clear))
        mid = {}
        for pand, q in per.items():
            # all photos of one ride count for hardly more than one
            many = Counter(a[3] for a in q)
            w = [a[1] / many[a[3]] ** 0.7 for a in q]
            m = middle([a[0] for a in q], w)
            # a second look: leave out what lies far from the middle, such as a wall half in the sun
            keep = [k for k, a in enumerate(q) if apart(a[0], m) < 1] or range(len(q))
            m = np.average([q[k][0] for k in keep], 0, [w[k] for k in keep])
            mid[pand] = (m, [q[k] for k in keep], q)
        # every ride has its own camera and weather: what it sees too blue or too light everywhere is its own doing
        off = defaultdict(list)
        for pand, (m, keep, q) in mid.items():
            for a in q:
                rest = [b[0] for b in q if b[3] != a[3]]
                if rest:
                    off[a[3]].append(a[0] - np.median(rest, 0))
        for ride, d in off.items():
            shift[ride] = shift[ride] + 0.6 * np.median(d, 0) * len(d) / (len(d) + 4)
        # together they see the city as it is
        every = np.average([shift[r] for r in off], 0, [len(off[r]) for r in off])
        for ride in off:
            shift[ride] = shift[ride] - every
    got = {}
    for pand, (m, keep, q) in mid.items():
        rides, n = len({a[3] for a in keep}), len(keep)
        sure = n >= 2 and n / len(q) >= 0.6 and max(apart(a[0], m) for a in keep) < 1
        if len(q) == 1:
            sure = q[0][5] and -2.6 < m[0] < -0.15
        got[pand] = (m, sure, n, len(q), rides)
    return got, mid, shift


def look(job):
    return parts(*job)


def load(folder):
    d = json.load(open(f"{folder}/seen.json"))
    fronts = d["fronts"]
    # [front, photo, ride, metres away, how upright its lines are, panorama, how wrong its roofs are, were, and metres it may be off]
    seen = [s for s in d["seen"] if s[4] >= UPRIGHT]
    jobs = [(f"{folder}/p/{s[0]}_{s[1]}.webp", fronts[str(s[0])][6]) for s in seen]
    with ProcessPoolExecutor() as pool:
        found = list(pool.map(look, jobs, chunksize=64))
    return fronts, [[s[0], s[1], s[2], s[3], f, s[5:]] for s, f in zip(seen, found) if f]


def paint(m, year):
    """From what photos see to what the game needs: linear red, green and blue, and whether it is plaster.

    Haze, joints and the sky make brick paler in photos than it is, so its hue is stretched to that of Dutch brick:
    on average exp(0.6) times as much red as green, and exp(-0.42) times as much blue.
    """
    y, rg, bg = m
    plaster = y > -0.8 and rg < 0.3
    if plaster:
        # lime and paint are cream here; the blue that photos see in it is the sky
        light = np.clip(math.exp(y) * 1.1, 0.48, 0.86)
        rg, bg = np.clip(0.05 + rg, 0.0, 0.3), np.clip(bg * 1.4 - 0.12, -0.6, -0.08)
        # yellow paint goes to ochre, not to green
        rg = max(rg, 0.02 - 0.4 * bg)
    else:
        light = np.clip(math.exp(y) * 1.05, 0.085, 0.42)
        rg, bg = np.clip(0.6 + (rg - BRICK[0]) * 1.3, 0.1, 1.15), np.clip(-0.42 + (bg - BRICK[1]) * 1.3, -0.95, -0.05)
        # clay never fires to purple
        bg = min(bg, -0.2 - 0.25 * rg)
    c = np.array([math.exp(rg), 1, math.exp(bg)])
    c *= light / (c @ Y[::-1])
    return [int(round(v)) for v in np.clip(c * 255, 8, 235)], int(plaster)


# how brick looks in these photos on average: log of red and of blue against green
BRICK = (0.25, -0.11)

if __name__ == "__main__":
    fronts, seen = load(sys.argv[1])
    got, mid, _ = agree(fronts, seen)
    where = defaultdict(list)
    for f in fronts.values():
        where[f[0]].append(f)
    brick = np.array([m for m, sure, *_ in got.values() if sure and m[0] <= -0.8])
    print(len(got), "buildings seen,", sum(q[1] for q in got.values()), "sure; brick looks like", brick.mean(0).round(2), brick.std(0).round(2))
    rows, used = [], set()
    for pand in sorted(got):
        m, sure, *_ = got[pand]
        if not sure:
            continue
        f = max(where[pand], key=lambda q: q[5])
        rgb, plaster = paint(m, f[7])
        rows.append([pand, round(f[1]), round(f[2]), int(f[7]), *rgb, plaster])
        used |= {a[2] for a in mid[pand][1]}
    by = json.load(open(f"{sys.argv[1]}/makers.json"))
    made = Counter(by[p] for p in used)
    print(len(rows), "buildings,", sum(r[7] for r in rows), "of plaster, from", len(used), "photos by", len(made), "people")
    with open(sys.argv[2], "w") as f:
        f.write('{\n  "from": "Measured in street photos on Mapillary (CC BY-SA 4.0)",\n')
        f.write('  "makers": ' + json.dumps([k for k, _ in made.most_common()], ensure_ascii=False) + ',\n  "list": [\n')
        f.write(",\n".join("    " + json.dumps(r) for r in rows) + "\n  ]\n}\n")
