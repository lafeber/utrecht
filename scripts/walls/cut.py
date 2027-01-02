"""Step 3: cuts the fronts of the city out of the photos, as if seen from right in front of them.

Usage: MAPILLARY_TOKEN=... python scripts/walls/cut.py <fronts.json> <views.json> <folder of the branch walls-look> <places.json> <out>

Writes walls.tar with <front>_<photo>.webp, 16 pixels to the metre, black where something else than a wall is (people and
cars first of all), and seen.json.
"""

import glob, io, json, math, os, sys, tarfile, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
from common import EYE, PANE, WALL, choose, fetch, project

PX = 16


def straight(front, place, img, what, info, px=PX, edge=0.0, top=14):
    """The wall from its left to its right for who stands in the street, and which of its pixels are wall."""
    h, w = img.shape[:2]
    _, x, y, nx, ny, W, H = front[:7]
    W, H = min(W, 16) + 2 * edge, min(H, top) + edge
    k = 2  # a little finer first, so that small things do not flicker
    c, r = int(W * px * k), int(H * px * k)
    s, up = (np.arange(c) + 0.5) / px / k - W / 2, H - (np.arange(r) + 0.5) / px / k
    S, U = np.meshgrid(s, up)
    e, n = x - place[0] - ny * S, y - place[1] + nx * S
    # the camera looked a little further to the right or left than it says
    t = math.radians(-place[2])
    P = np.stack([e * math.cos(t) + n * math.sin(t), n * math.cos(t) - e * math.sin(t), U - EYE], -1)
    u, v = (np.nan_to_num(q, nan=-9).astype(np.float32) for q in project(P, info, w, h))
    ok = (u >= 0) & (v >= 0) & (u < w - 1) & (v < h - 1)
    flat = cv2.remap(img, u, v, cv2.INTER_LINEAR)
    m = cv2.remap(what, u * what.shape[1] / w, v * what.shape[0] / h, cv2.INTER_NEAREST)
    wall = ok & ((m == WALL) | (m == PANE))
    return cv2.resize(flat, (c // k, r // k), interpolation=cv2.INTER_AREA), wall[::k, ::k][: r // k, : c // k], ok[::k, ::k][: r // k, : c // k]


def level(flat, ok):
    """How much of the lines runs level or upright, 0..1: low where the photo does not lie as it says it does."""
    g = cv2.GaussianBlur(cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1)
    x, y = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    m = np.hypot(x, y) * (cv2.erode(ok.astype(np.uint8), np.ones((7, 7))) > 0)
    a = np.degrees(np.arctan2(y, x)) % 90
    return float(m[(a < 6) | (a > 84)].sum() / max(m.sum(), 1e-6))


def main():
    fronts, views = (json.load(open(p)) for p in sys.argv[1:3])
    places, out = json.load(open(sys.argv[4])), sys.argv[5]
    os.makedirs(out, exist_ok=True)
    cameras, maps = {}, {}
    for p in sorted(glob.glob(f"{sys.argv[3]}/part-*")):
        cameras |= json.load(open(f"{p}/cameras.json"))
        with tarfile.open(f"{p}/look.tar") as box:
            for q in box:
                maps[q.name[:-4]] = box.extractfile(q).read()
    there = []
    for v in views["list"]:
        p = places.get(v[0])
        if p and p[3] < 0.2:
            there.append([v[0], p[0], p[1], ((v[3] or 0) + p[2]) % 360, *v[4:]])
    by = defaultdict(list)
    for i, take in choose(fronts, there):
        for v in take:
            by[v[0]].append((i, v))
    print(len(by), "photos,", sum(len(q) for q in by.values()), "pieces")
    began, seen = time.time(), []

    def one(pic):
        try:
            img, _ = fetch(pic)
        except Exception:
            return []
        what = cv2.imdecode(np.frombuffer(maps[pic], np.uint8), cv2.IMREAD_UNCHANGED)
        res = []
        for i, v in by[pic]:
            f = fronts[i]
            flat, wall, ok = straight(f, places[pic], img, what, cameras[pic])
            if wall.mean() < 0.2:
                continue
            data = cv2.imencode(".webp", np.where(wall[..., None], flat, 0), [cv2.IMWRITE_WEBP_QUALITY, 75])[1].tobytes()
            far = math.hypot(v[1] - f[1], v[2] - f[2])
            res.append(([i, pic, v[8], round(far, 1), round(level(flat, ok), 2), v[5], *places[pic][3:]], data))
        return res

    with ThreadPoolExecutor(16) as pool, tarfile.open(f"{out}/walls.tar", "w") as box:
        for k, res in enumerate(pool.map(one, by)):
            for s, data in res:
                q = tarfile.TarInfo(f"{s[0]}_{s[1]}.webp")
                q.size = len(data)
                box.addfile(q, io.BytesIO(data))
                seen.append(s)
            if k % 500 == 0:
                print(k, len(seen), round(time.time() - began), "s", flush=True)
    used = sorted({s[0] for s in seen})
    json.dump({"fronts": {i: fronts[i] for i in used}, "seen": seen}, open(f"{out}/seen.json", "w"))
    json.dump({p: cameras[p]["by"] for p in sorted({s[1] for s in seen})}, open(f"{out}/makers.json", "w"))


if __name__ == "__main__":
    main()
