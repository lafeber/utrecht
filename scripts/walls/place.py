"""Step 2: works out where the photos were really taken.

A phone is easily a few metres off, and then you look at the house next door. But the edge between roofs and sky in a
photo fits the roofs of the city at one spot only. Photos of one ride are off by about the same, so they decide together.

Usage: python scripts/walls/place.py <views.json> <folder of the branch walls-look> <public/city> <out: places.json>
"""

import glob, gzip, json, math, struct, sys, tarfile
from collections import defaultdict

import cv2
import numpy as np
from common import EYE, PANE, SKY, WALL, directions
from numba import njit, prange
from scipy.spatial import cKDTree

REACH, TURN = 12, 12  # how far a photo may be off: metres, degrees
DATA = {"i8": "i1", "u8": "u1", "i16": "<i2", "u16": "<u2", "u32": "<u4", "f32": "<f4"}


def read(path):
    b = gzip.open(path).read()
    n = struct.unpack("<I", b[:4])[0]
    head = json.loads(b[4 : 4 + n])
    start = -(-(4 + n) // 4) * 4
    return head, lambda k: np.frombuffer(b, DATA[head["arrays"][k][0]], head["arrays"][k][2], start + head["arrays"][k][1])


@njit(cache=True)
def stamp(roof, T, x0, y0):
    """The height of the top of every building, per square of half a metre."""
    for q in T:
        ax, ay, az, bx, by, bz, cx, cy, cz = q
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-4:
            continue
        for j in range(int((min(ay, by, cy) - y0) * 2), int((max(ay, by, cy) - y0) * 2) + 1):
            for i in range(int((min(ax, bx, cx) - x0) * 2), int((max(ax, bx, cx) - x0) * 2) + 1):
                if not (0 <= j < roof.shape[0] and 0 <= i < roof.shape[1]):
                    continue
                px, py = x0 + (i + 0.5) / 2, y0 + (j + 0.5) / 2
                u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den
                v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den
                if u > -0.02 and v > -0.02 and u + v < 1.02:
                    roof[j, i] = max(roof[j, i], u * az + v * bz + (1 - u - v) * cz)


def city(folder):
    names = [p for p in glob.glob(f"{folder}/*_*.bin")]
    at = np.array([[int(k) for k in p.split("/")[-1][:-4].split("_")] for p in names])
    lo, hi = at.min(0), at.max(0) + 1
    x0, y0 = lo * 200
    shape = tuple((hi - lo)[::-1] * 400)
    roof, ground = np.full(shape, -99, np.float32), np.full(shape, np.nan, np.float32)
    for p, (tx, ty) in zip(names, at):
        _, get = read(p)
        P = get("bp").reshape(-1, 3) / 256
        P = np.stack([P[:, 0] + tx * 200 + 100, ty * 200 + 100 - P[:, 2], P[:, 1]], 1)
        stamp(roof, P[get("bi").astype(int)].reshape(-1, 9).astype(np.float64), float(x0), float(y0))
        j, i = (ty - lo[1]) * 400, (tx - lo[0]) * 400
        h = np.cumsum(get("lowH").astype(np.int16), dtype=np.int16).reshape(400, 400) / 100
        ground[j : j + 400, i : i + 400] = np.where(get("low").reshape(400, 400) == 9, np.nan, h)
    return roof, ground, float(x0), float(y0)


@njit(cache=True, parallel=True)
def fit(roof, x0, y0, x, y, z, az, el, sky, n):
    """How many of the points are wrongly sky or wall, for every step east, north and turn."""
    m, t = 2 * REACH + 1, 2 * TURN + 1
    out = np.zeros((m, m, t), np.float32)
    for a in prange(m):
        top = np.zeros(720)
        for b in range(m):
            px, py = x + a - REACH, y + b - REACH
            i, j = int((px - x0) * 2), int((py - y0) * 2)
            if not (0 <= i < roof.shape[1] and 0 <= j < roof.shape[0]) or roof[j, i] > z - 1:
                out[a, b] = 1  # nobody takes photos inside a wall
                continue
            for k in range(720):
                s, c, best, r = math.sin(math.radians(k / 2)), math.cos(math.radians(k / 2)), -2.0, 1.0
                while r < 130:
                    i, j = int((px + s * r - x0) * 2), int((py + c * r - y0) * 2)
                    if not (0 <= i < roof.shape[1] and 0 <= j < roof.shape[0]):
                        break
                    e = (roof[j, i] - z) / r
                    if e > best:
                        best = e
                    r += 0.4 + r * 0.012
                top[k] = math.atan(best)
            for d in range(t):
                wrong = np.zeros(2)
                for q in range(len(az)):
                    k = int(az[q] * 2 + (d - TURN) * 2) % 720
                    over = el[q] - top[k]
                    # a point just past the edge is hardly wrong
                    if sky[q] and over < 0:
                        wrong[0] += min(1.0, -over / 0.05)
                    elif not sky[q] and over > 0:
                        wrong[1] += min(1.0, over / 0.05)
                out[a, b, d] = wrong[0] / n[0] + wrong[1] / n[1]
    return out


def main():
    views = {v[0]: v for v in json.load(open(sys.argv[1]))["list"]}
    folder = sys.argv[2]
    roof, ground, x0, y0 = city(sys.argv[3])
    print("city", roof.shape)
    cameras, maps = {}, {}
    for p in sorted(glob.glob(f"{folder}/part-*")):
        cameras |= json.load(open(f"{p}/cameras.json"))
        with tarfile.open(f"{p}/look.tar") as box:
            for q in box:
                maps[q.name[:-4]] = box.extractfile(q).read()
    print(len(cameras), "photos")
    rides = defaultdict(list)
    for pic in cameras:
        rides[views[pic][8]].append(pic)
    places, moved, gains = {}, [], []
    for count, (ride, pics) in enumerate(rides.items()):
        score = {}
        for pic in pics:
            cam, v = cameras[pic], views[pic]
            m = cv2.imdecode(np.frombuffer(maps[pic], np.uint8), cv2.IMREAD_UNCHANGED)
            h, w = m.shape
            step = max(4, w // 110)
            V, U = np.mgrid[step // 2 : h : step, step // 2 : w : step]
            what = m[V, U].ravel()
            d, ok = directions(U.ravel() / w, V.ravel() / h, cam)
            use = ok & ((what == SKY) | (what == WALL) | (what == PANE)) & (d[:, 2] > -0.05)
            sky = what[use] == SKY
            if sky.sum() < 40 or (~sky).sum() < 40:
                continue
            d = d[use]
            i, j = int((v[1] - x0) * 2), int((v[2] - y0) * 2)
            near = ground[max(0, j - 8) : j + 9, max(0, i - 8) : i + 9]
            if near.size == 0 or np.isnan(near).all():
                continue
            z = float(np.nanmedian(near)) + EYE
            az, el = np.degrees(np.arctan2(d[:, 0], d[:, 1])) % 360, np.arctan2(d[:, 2], np.hypot(d[:, 0], d[:, 1]))
            score[pic] = fit(roof, x0, y0, v[1], v[2], z, az, el, sky, np.array([sky.sum(), (~sky).sum()], float))
        if not score:
            continue
        keys = list(score)
        at, S = np.array([views[p][1:3] for p in keys]), np.stack([score[p] for p in keys])
        g = np.arange(-REACH, REACH + 1)
        t = np.arange(-TURN, TURN + 1)
        # rather no move than one that hardly helps
        dull = 0.0012 * np.hypot(g[:, None], g[None, :])[..., None] + 0.002 * abs(t)
        tree = cKDTree(at)
        for k, pic in enumerate(keys):
            friends = tree.query(at[k], min(12, len(keys)))[1]
            friends = np.atleast_1d(friends)
            dist = np.hypot(*(at[friends] - at[k]).T)
            friends, dist = friends[dist < 60], dist[dist < 60]
            weight = np.exp(-dist / 25)
            total = np.tensordot(weight, S[friends], 1) / weight.sum() + dull
            a, b, c = np.unravel_index(np.argmin(total), total.shape)
            # other spots that fit about as well
            I, J, _ = np.nonzero(total < total[a, b, c] + 0.015)
            v = views[pic]
            # how wrong it still is, how wrong it was where the phone thought it was, and how sure that is in metres
            places[pic] = [
                round(v[1] + float(g[a]), 1),
                round(v[2] + float(g[b]), 1),
                int(t[c]),
                round(float(S[k][a, b, c]), 3),
                round(float(S[k][REACH, REACH, TURN]), 3),
                round(float(np.hypot(g[I] - g[a], g[J] - g[b]).mean()), 1),
            ]
            moved.append((g[a], g[b], t[c]))
        if count % 50 == 0:
            print(count, "of", len(rides), "rides", flush=True)
    json.dump(places, open(sys.argv[4], "w"))
    M, Q = np.array(moved), np.array([p[3:5] for p in places.values()])
    print(len(places), "placed; moved (m)", np.percentile(np.hypot(M[:, 0], M[:, 1]), [10, 50, 90]), "turned", np.percentile(abs(M[:, 2]), [50, 90]))
    print("wrong before", np.median(Q[:, 1]), "after", np.median(Q[:, 0]))


if __name__ == "__main__":
    main()
