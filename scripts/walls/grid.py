"""Step 6: turns the windows and doors that were found into a layout for every front: columns, storeys, sizes, the door.

Usage: python scripts/walls/grid.py <folder of the branch walls, unpacked in p/> <folder of the branch panes, or a .json> <scripts/data/panes.json>

A layout only counts when the windows stand in a tidy grid, and when most photos of the front see the same one.
"""

import glob, json, math, sys
from collections import Counter, defaultdict

import cv2
import numpy as np


def overlap(a, b):
    """The part of the smaller box that lies in the other one."""
    w, h = min(a[3], b[3]) - max(a[2], b[2]), min(a[5], b[5]) - max(a[4], b[4])
    if w <= 0 or h <= 0:
        return 0
    return w * h / min((a[3] - a[2]) * (a[5] - a[4]), (b[3] - b[2]) * (b[5] - b[4]))


def single(boxes):
    """One box per window: no boxes round several windows, and not the sash as well as the frame."""
    boxes = [b for b in boxes if sum(overlap(b, c) > 0.8 and (c[3] - c[2]) < 0.6 * (b[3] - b[2]) for c in boxes if c is not b) < 2]
    out = []
    for b in sorted(boxes, key=lambda b: -b[1] - 0.1 * min(1.5, (b[3] - b[2]) * (b[5] - b[4]))):
        if all(overlap(b, c) < 0.35 for c in out):
            out.append(b)
    return out


def groups(v, gap):
    """Numbers that lie together: lists of their places in v, from low to high."""
    o = np.argsort(v)
    out = [[o[0]]] if len(o) else []
    for a, b in zip(o, o[1:]):
        if v[b] - np.mean([v[k] for k in out[-1]]) > gap:
            out.append([])
        out[-1].append(b)
    return out


def fit(W, H, boxes, see):
    """The layout in one photo, or None. see(x, y): whether the wall could be seen there."""
    wins = [b for b in boxes if "window" in b[0] and 0.35 < b[3] - b[2] < 3.6 and 0.45 < b[5] - b[4] < 3.2]
    wins = [b for b in single(wins) if abs(b[2] + b[3]) / 2 < W / 2 - 0.15]
    mid = np.array([[(b[2] + b[3]) / 2, (b[4] + b[5]) / 2, (b[3] - b[2]) / 2, (b[5] - b[4]) / 2] for b in wins]).reshape(-1, 4)
    up = mid[(mid[:, 1] > 3.1) & (mid[:, 1] < H + 0.3)]
    one = H < 4.6  # a house of one storey and a roof
    if one:
        up = mid[mid[:, 1] < H]
    if len(up) < (2 if W < 4.5 or one else 3):
        return None
    hx, hy = np.median(up[:, 2]), np.median(up[:, 3])
    rows = [g for g in groups(up[:, 1], 1.1)]
    big = max(map(len, rows))
    rows = [g for g in rows if len(g) >= big * 0.5]
    use = np.concatenate([up[g] for g in rows])
    cols = groups(use[:, 0], 0.55)
    cols = [g for g in cols if len(g) >= 0.5 * len(rows)]
    x = np.array([np.median(use[g, 0]) for g in cols])
    n = len(x)
    if n == 0 or n > 20 or (n == 1 and W > 5.5):
        return None
    pitch = np.diff(x).mean() if n > 1 else W
    wonky = np.abs(np.diff(x) - pitch).max() / pitch if n > 1 else 0
    y = np.array([np.median(up[g, 1]) for g in rows])
    # is every place of the grid that could be seen filled?
    full = sum(any(abs(u[0] - a) < 0.5 and abs(u[1] - b) < 0.6 for u in up) for a in x for b in y)
    could = max(1, sum(see(a, b) for a in x for b in y))
    # columns that must be there beside the ones that were seen, or that were not seen because something hid them
    left, right = x[0] + W / 2, W / 2 - x[-1]
    if max(left, right) > pitch * 1.25 + 0.3 and not all(see(a, y[0]) for a in np.linspace(-W / 2 + 0.3, W / 2 - 0.3, 9)):
        return None
    if max(left, right) > pitch * 1.6 + 0.3 and n > 1:
        return None
    dy = np.diff(y)
    if len(dy) and (dy.max() > 4.3 or dy.min() < 2.1):
        return None
    doors = [b for b in boxes if b[0].startswith("door") and b[1] > 0.3 and 0.65 < b[3] - b[2] < 1.7 and 1.8 < b[5] - b[4] < 3.6 and b[4] < 0.9]
    door = None
    if doors:
        b = max(doors, key=lambda b: b[1])
        d = np.abs(x - (b[2] + b[3]) / 2)
        if d.min() < pitch * 0.5:
            door = int(d.argmin())
    good = min(1, full / could) * (1 - min(1, wonky * 1.5)) * min(1, len(up) / 5) * (1 if len(y) > 1 or one else 0.85)
    return {"n": n, "x": x, "pitch": pitch, "y": y, "hx": hx, "hy": hy, "door": door, "good": good, "one": one, "wins": wins, "seen": len(up)}


def frame_of(path, W, wins, white):
    """Whether the frames are light or dark, and of what hue: a number of PAINTS in src/world/layout.js, or None."""
    pic = cv2.imread(path)
    if pic is None:
        return None
    lin = (pic.astype(np.float32) / 255) ** 2.2
    h, w = pic.shape[:2]
    got = []
    for b in wins:
        x0, x1, y0, y1 = (int(round(v)) for v in ((b[2]) * 16 + w / 2, b[3] * 16 + w / 2, h - b[5] * 16, h - b[4] * 16))
        if x0 < 1 or y0 < 1 or x1 > w - 2 or y1 > h - 2:
            continue
        side = np.concatenate([lin[y0 + 3 : y1 - 3, x0 - 1 : x0 + 3].max(1, initial=0), lin[y0 + 3 : y1 - 3, x1 - 3 : x1 + 1].max(1, initial=0)])
        dark = np.concatenate([lin[y0 + 3 : y1 - 3, x0 : x0 + 2].reshape(-1, 3), lin[y0 + 3 : y1 - 3, x1 - 2 : x1].reshape(-1, 3)])
        if len(side) > 6:
            got.append([np.median(side, 0)[::-1], np.median(dark, 0)[::-1]])
    if len(got) < 2:
        return None
    light, dark = (np.median([g[k] for g in got], 0) / np.maximum(white, 0.02) for k in (0, 1))
    y = light @ [0.21, 0.72, 0.07]
    if y > 0.5:
        return 1 if light[2] < light[1] * 0.72 else 0
    if y > 0.26:
        return None
    r, g, b = dark + 1e-3
    return 2 if g > r * 1.12 and g > b * 1.05 else 4 if r > g * 1.35 else 3


def main():
    folder = sys.argv[1]
    d = json.load(open(f"{folder}/seen.json"))
    fronts, loose = d["fronts"], {(s[0], s[1]): s for s in d["seen"]}
    if sys.argv[2].endswith(".json"):
        found = json.load(open(sys.argv[2]))
    else:
        found = [q for p in sorted(glob.glob(f"{sys.argv[2]}/part-*/panes.json")) for q in json.load(open(p))]
    per = defaultdict(list)
    for i, pic, white, vis, boxes in found:
        f = fronts[str(i)]
        W, H = f[5], f[6]
        if W > 15.5:
            continue
        wide = min(W, 16) + 2

        def see(x, y):
            r, c = len(vis) - 1 - int(y * 2), int((x + wide / 2) * 2)
            return 0 <= r < len(vis) and 0 <= c < len(vis[0]) and vis[r][c] == "1"

        got = fit(W, H, boxes, see)
        if got:
            got["frame"] = frame_of(f"{folder}/p/{i}_{pic}.webp", W, got["wins"], np.array(white))
            got["loose"] = loose[(i, pic)][8]
            per[i].append(got)
    rows, why = [], Counter()
    for i, fits in per.items():
        f = fronts[str(i)]
        W, H = f[5], f[6]
        fits.sort(key=lambda q: -q["good"] / (1 + q["loose"] / 6))
        best = fits[0]
        same = [q for q in fits if q["n"] == best["n"] and abs(q["hx"] / best["hx"] - 1) < 0.35 and len(q["y"]) == len(best["y"])]
        if best["good"] < (0.36 if len(same) > 1 else 0.58):
            why["untidy"] += 1
            continue
        if len(same) * 2 < len(fits):
            why["photos differ"] += 1
            continue
        n, hx, hy = best["n"], float(np.median([q["hx"] for q in same])), float(np.median([q["hy"] for q in same]))
        bw = float(np.median([q["pitch"] for q in same])) if n > 1 else W
        # the grid stands in the middle of the front, unless photos agree that it does not
        mid = [float(q["x"].mean()) for q in same]
        m = float(np.median(mid))
        m = m if len(mid) > 1 and np.ptp(mid) < 0.5 or best["loose"] < 0.9 else 0.0
        room = W - n * bw
        if n > 1 and room < -0.25 * bw:
            why["too wide"] += 1
            continue
        bw = min(bw, W / n)
        off = float(np.clip(m + W / 2 - n * bw / 2, 0, W - n * bw))
        y = np.median([q["y"] for q in same], 0)
        row = {"count": n, "off": off, "bw": bw, "hx": min(hx, bw / 2 - 0.08), "hy": hy}
        if best["one"]:
            row |= {"floors": 1}
        else:
            fh = float(np.diff(y).mean()) if len(y) > 1 else None
            up = max(len(y), round((H - y[0]) / fh + 0.54)) if fh else max(1, round((H - y[0]) / 3.0 + 0.54))
            gfh, cy = (H - up * fh, y[0] - H + up * fh) if fh else (None, None)
            if not fh or not (2.4 < gfh < 5.5 and hy + 0.12 < cy < fh - hy - 0.1):
                fh = (H - y[0]) / (up - 0.54)
                gfh, cy = y[0] - 0.54 * fh, 0.54 * fh
            if not (2.3 < gfh < 6 and 2.1 < fh < 4.6) and up > 1:
                # the top row may be dormers, or the eave may be lower than the wall
                up -= 1
                fh = (H - y[0]) / (up - 0.54)
                gfh, cy = y[0] - 0.54 * fh, 0.54 * fh
            if not (2.3 < gfh < 6 and 2.1 < fh < 4.6):
                why["heights"] += 1
                continue
            row |= {"floors": up + 1, "gfh": gfh, "cy": cy}
        doors = Counter(q["door"] for q in same if q["door"] is not None)
        if doors:
            row["door"] = doors.most_common(1)[0][0]
        paint = Counter(q["frame"] for q in same if q["frame"] is not None)
        if paint and paint.most_common(1)[0][1] * 2 > sum(paint.values()):
            row["frame"] = paint.most_common(1)[0][0]
        rows.append([f[0], round(f[1], 1), round(f[2], 1), int(f[7]), {k: round(float(v), 2) if isinstance(v, float) else int(v) for k, v in row.items()}])
    rows.sort(key=lambda r: r[:3])
    print(len(per), "fronts with a grid,", len(rows), "kept of", len({r[0] for r in rows}), "buildings;", dict(why))
    print("frames", Counter(r[4].get("frame") for r in rows), "doors", sum("door" in r[4] for r in rows))
    with open(sys.argv[3], "w") as out:
        out.write('{\n  "from": "Measured in street photos on Mapillary (CC BY-SA 4.0), see walls.json for the makers",\n  "list": [\n'.replace("\\\n", "\n"))
        out.write(",\n".join("    " + json.dumps(r) for r in rows) + "\n  ]\n}\n")


if __name__ == "__main__":
    main()
