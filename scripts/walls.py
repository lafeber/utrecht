"""Looks up the fronts of the city in open street photos and notes which colours they have.

Usage: MAPILLARY_TOKEN=... python scripts/walls.py <fronts.json> <views.json> <out folder> [how many fronts to try] [part/parts]

Writes seen.json: for every front and photo the main colours in the wall. scripts/walls_agree.py makes walls.json of that.
With a number it also draws sheet-*.jpg, to judge by eye whether the right piece of the right photo was taken.
"""

import io, json, math, os, random, sys, tarfile, time, urllib.request
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
from scipy.spatial import cKDTree
from transformers import AutoImageProcessor, UperNetForSemanticSegmentation

SINCE, FAR, SLANT, MOST = 201700, 32, math.cos(math.radians(68)), 6
EYE = 2.0  # how high a camera is above the street, m
UPRIGHT = 0.28  # how much of the lines in a wall must run level or upright
PX = 24  # pixels per metre in the straightened wall
# tells building, window, tree, sky and so on apart; open, MIT
MODEL = "openmmlab/upernet-convnext-tiny"
STONE = (0, 1, 25, 48)  # wall, building, house, skyscraper in the words of ADE20K


def choose(fronts, views):
    """The best photos for every front: near, straight on, and with nothing built in between."""
    V = [v for v in views if v[4] >= SINCE]
    at = np.array([[v[1], v[2]] for v in V])
    F = np.array([f[1:7] for f in fronts], float)
    mid, n, w = F[:, :2], F[:, 2:4], F[:, 4]
    t = np.stack([-n[:, 1], n[:, 0]], 1)
    a, b = mid - t * w[:, None] / 2, mid + t * w[:, None] / 2
    near, walls = cKDTree(at), cKDTree(mid)

    def blocked(i, p):
        q = mid[i] + n[i] * 0.4
        c = (p + q) / 2
        k = np.array([j for j in walls.query_ball_point(c, FAR / 2 + 14) if j != i])
        if not len(k):
            return False
        d, e = q - p, b[k] - a[k]
        den = d[0] * e[:, 1] - d[1] * e[:, 0]
        den[np.abs(den) < 1e-9] = 1e-9
        r = a[k] - p
        s = (r[:, 0] * e[:, 1] - r[:, 1] * e[:, 0]) / den
        u = (r[:, 0] * d[1] - r[:, 1] * d[0]) / den
        return bool(np.any((s > 0.01) & (s < 0.99) & (u > 0) & (u < 1)))

    todo = []
    for i in range(len(fronts)):
        found = []
        for j in near.query_ball_point(mid[i], FAR):
            d = at[j] - mid[i]
            r = np.hypot(*d)
            cos = d @ n[i] / max(r, 1e-6)
            if r < 2.5 or cos < SLANT:
                continue
            pano = V[j][5]
            if not pano:
                look = math.radians(V[j][3] or 0)
                if (-d[0] * math.sin(look) - d[1] * math.cos(look)) / r < math.cos(math.radians(36)):
                    continue
            found.append((cos * min(1, 14 / r) * (1.15 if pano else 1), j))
        found.sort(reverse=True)
        take, rides = [], defaultdict(int)
        for score, j in found[:40]:
            # photos from several rides say more than a row of photos from one
            if rides[V[j][8]] >= 2 or blocked(i, at[j]):
                continue
            rides[V[j][8]] += 1
            take.append(V[j])
            if len(take) == MOST:
                break
        if take:
            todo.append((i, take))
    return todo


TOKEN = os.environ["MAPILLARY_TOKEN"]
READ, NET = AutoImageProcessor.from_pretrained(MODEL), UperNetForSemanticSegmentation.from_pretrained(MODEL).eval()


def ask(url, secret=True):
    for k in range(5):
        try:
            head = {"authorization": f"OAuth {TOKEN}"} if secret else {}
            return urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=40).read()
        except Exception as e:
            if getattr(e, "code", 0) in (400, 404) or k == 4:
                raise
            time.sleep(2**k)


def fetch(pic):
    base = f"https://graph.mapillary.com/{pic}"
    info = json.loads(ask(base + "?fields=thumb_1024_url,creator,computed_rotation,camera_type,camera_parameters"))
    if "thumb_1024_url" not in info or "computed_rotation" not in info:
        return None
    img = cv2.imdecode(np.frombuffer(ask(info["thumb_1024_url"], False), np.uint8), cv2.IMREAD_COLOR)
    return img, info


def stone(img):
    """Which pixels are wall, and not window, tree, sky, sign, car or person."""
    x = READ(images=cv2.cvtColor(img, cv2.COLOR_BGR2RGB), size={"shortest_edge": 512}, return_tensors="pt")
    with torch.inference_mode():
        a = NET(**x).logits[0].float()
    a = torch.nn.functional.interpolate(a[None], img.shape[:2], mode="bilinear")[0].argmax(0).numpy()
    return cv2.erode(np.isin(a, STONE).astype(np.uint8), np.ones((3, 3)))


def project(P, info, w, h):
    """Points in metres east, north, up from the camera, to pixels (as OpenSfM does it)."""
    R, _ = cv2.Rodrigues(np.array(info["computed_rotation"], float))
    c = P @ R.T
    x, y, z = c[..., 0], c[..., 1], c[..., 2]
    kind = info.get("camera_type")
    if kind in ("spherical", "equirectangular"):
        lon, lat = np.arctan2(x, z), np.arctan2(-y, np.hypot(x, z))
        return (lon / (2 * np.pi) + 0.5) * w, (0.5 - lat / np.pi) * h
    f, k1, k2 = (list(info.get("camera_parameters") or []) + [0, 0, 0])[:3]
    f = f or 0.85
    if kind == "fisheye":
        l = np.hypot(x, y)
        th = np.arctan2(l, z)
        d = th * (1 + th**2 * (k1 + th**2 * k2)) / np.maximum(l, 1e-9)
        u, v = x * d, y * d
        bad = z <= 0
    else:
        zz = np.where(z > 0.05, z, np.nan)
        u, v = x / zz, y / zz
        r2 = u * u + v * v
        d = 1 + r2 * (k1 + k2 * r2)
        u, v, bad = u * d, v * d, ~(z > 0.05) | (r2 > 2.2)
    s = f * max(w, h)
    u, v = u * s + w / 2, v * s + h / 2
    u = np.where(bad, -9, u)
    return u, v


def straight(front, view, got):
    """The wall as if seen from right in front of it, and which of its pixels are really wall."""
    img, built, info = got
    h, w = img.shape[:2]
    _, x, y, nx, ny, W, H = front[:7]
    H = min(H, 14)
    c, r = int(min(W, 14) * PX), int(H * PX)
    s = (np.arange(c) + 0.5) / PX - c / PX / 2
    up = H - (np.arange(r) + 0.5) / PX
    S, U = np.meshgrid(s, up)
    # from left to right for who stands in the street
    P = np.stack([x - view[1] - ny * S, y - view[2] + nx * S, U - EYE], -1)
    u, v = (q.astype(np.float32) for q in project(P, info, w, h))
    u, v = np.nan_to_num(u, nan=-9), np.nan_to_num(v, nan=-9)
    ok = (u >= 0) & (v >= 0) & (u < w - 1) & (v < h - 1)
    flat = cv2.remap(img, u, v, cv2.INTER_AREA)
    return flat, ok & (cv2.remap(built, u, v, cv2.INTER_NEAREST) > 0), ok


def level(flat, ok):
    """How much of the lines runs level or upright, 0..1: low where the photo does not lie as it says it does."""
    g = cv2.GaussianBlur(cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.5)
    x, y = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    m = np.hypot(x, y) * (cv2.erode(ok.astype(np.uint8), np.ones((9, 9))) > 0)
    a = np.degrees(np.arctan2(y, x)) % 90
    return float(m[(a < 6) | (a > 84)].sum() / max(m.sum(), 1e-6))


LIN = np.array([(i / 255 / 12.92) if i / 255 < 0.04045 else ((i / 255 + 0.055) / 1.055) ** 2.4 for i in range(256)])


def colours(flat, wall, low, high, H):
    """The main colours of the part between two heights: [share, r, g, b], linear, the largest first."""
    r = flat.shape[0]
    a, b = max(0, int((min(H, 14) - high) * PX)), min(r, int((min(H, 14) - low) * PX))
    m, e = flat.shape[1] // 14, None
    pic, ok = flat[a:b, m : flat.shape[1] - m], wall[a:b, m : flat.shape[1] - m]
    if ok.size == 0 or ok.mean() < 0.3 or ok.sum() < 900:
        return None
    lab = cv2.cvtColor(cv2.medianBlur(pic, 5), cv2.COLOR_BGR2LAB)[ok].astype(np.float32)
    lab = lab[:: max(1, len(lab) // 9000)]
    lab[:, 0] *= 0.6
    cv2.setRNGSeed(1)
    _, label, mid = cv2.kmeans(lab, 5, None, (3, 30, 0.5), 2, cv2.KMEANS_PP_CENTERS)
    label, out = label.ravel(), []
    mid[:, 0] /= 0.6
    for k in range(5):
        q = cv2.cvtColor(np.uint8([[np.clip(mid[k], 0, 255)]]), cv2.COLOR_LAB2BGR)[0, 0]
        out.append([round(float((label == k).mean()), 3), *(round(float(LIN[q[j]]), 4) for j in (2, 1, 0))])
    out.sort(reverse=True)
    return [round(float(ok.mean()), 2), out]


def main():
    fronts, views = (json.load(open(p)) for p in sys.argv[1:3])
    out = sys.argv[3]
    os.makedirs(out, exist_ok=True)
    todo = choose(fronts, views["list"])
    print(len(fronts), "fronts,", len(todo), "with a photo,", len({fronts[i][0] for i, _ in todo}), "buildings")
    few = int((sys.argv + [0])[4] or 0)
    if few:
        random.seed(4)
        mid = [q for q in todo if len(q[1]) >= 3 and math.hypot(fronts[q[0]][1] - 136700, fronts[q[0]][2] - 455800) < 900]
        todo = random.sample(mid, few)
    by = defaultdict(list)
    for i, take in todo:
        for v in take:
            by[v[0]].append((i, v))
    part, parts = (int(q) for q in (sys.argv[5] if len(sys.argv) > 5 else "0/1").split("/"))
    by = {p: by[p] for p in sorted(by)[part::parts]}
    print(len(by), "photos")
    makers, patches, began = {}, defaultdict(list), time.time()

    box = tarfile.open(f"{out}/walls.tar", "w")

    def named(name, size):
        q = tarfile.TarInfo(name)
        q.size = size
        return q

    def load(pic):
        try:
            return pic, fetch(pic)
        except Exception as e:
            return pic, repr(e)[:90].replace(TOKEN, "***")

    def measure(pic, got):
        res = []
        h, w = got[0].shape[:2]
        # the light in the whole photo: what a grey thing would look like
        light = [round(float((LIN[got[0][..., j]] ** 4).mean() ** 0.25), 4) for j in (2, 1, 0)]
        img, info = got
        # a photo that lies askew is no use, and telling what is in it takes seconds
        blank = np.zeros((h, w), np.uint8)
        right = {i: level(*straight(fronts[i], v, (img, blank, info))[::2]) for i, v in by[pic]}
        if not few and max(right.values()) < UPRIGHT:
            return res
        got = img, stone(img), info
        for i, v in by[pic]:
            f = fronts[i]
            if not few and right[i] < UPRIGHT:
                continue
            flat, wall, ok = straight(f, v, got)
            H = f[6]
            top = colours(flat, wall, 3.6 if H > 5.6 else 0.6, H - 0.4, H)
            foot = colours(flat, wall, 0.5, 3.0, H) if H > 5.6 else None
            if few:
                patches[i].append((flat, wall, top, foot, right[i]))
            if wall.mean() > 0.2:
                # the wall alone, without people and cars, at 16 pixels to the metre
                small = np.where(wall[..., None], flat, 0)
                size = [max(1, round(q * 16 / PX)) for q in flat.shape[1::-1]]
                ok, data = cv2.imencode(".webp", cv2.resize(small, size, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 72])
                box.addfile(named(f"{i}_{pic}.webp", data.size), io.BytesIO(data.tobytes()))
                d = math.hypot(v[1] - f[1], v[2] - f[2])
                res.append([i, pic, v[4], v[8], round(d, 1), round(right[i], 2), light, top, foot])
        return res

    seen, wrong, kinds = [], defaultdict(int), defaultdict(int)
    with ThreadPoolExecutor(12) as pool:
        ahead, rest, k = deque(), iter(by), 0
        while True:
            while len(ahead) < 40 and (pic := next(rest, None)):
                ahead.append(pool.submit(load, pic))
            if not ahead:
                break
            pic, got = ahead.popleft().result()
            if isinstance(got, tuple):
                makers[pic] = got[1].get("creator", {}).get("username", "?")
                kinds[str(got[1].get("camera_type"))] += 1
                seen += measure(pic, got)
            else:
                wrong[str(got)] += 1
            if k % 200 == 0:
                print(k, len(seen), round(time.time() - began), "s", flush=True)
            k += 1
    box.close()
    print("cameras", dict(kinds), "failed", dict(sorted(wrong.items(), key=lambda q: -q[1])[:6]))
    # the front itself goes along, so that the result does not hang on the order of the list
    used = sorted({s[0] for s in seen})
    json.dump({"fronts": {i: fronts[i] for i in used}, "seen": seen}, open(f"{out}/seen.json", "w"))
    with open(f"{out}/makers.json", "w") as f:
        json.dump(makers, f)
    for page in range(0, len(todo), 10) if few else []:
        rows = []
        for i, _ in todo[page : page + 10]:
            row = np.full((200, 1500, 3), 60, np.uint8)
            cv2.putText(row, f"{i} {fronts[i][7]}", (100, 197), 0, 0.45, (255, 255, 255), 1)
            x = 4
            for flat, wall, top, foot, right in patches[i][:6]:
                s = min(170 / flat.shape[0], 200 / flat.shape[1])
                small = cv2.resize(flat, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
                hide = cv2.resize(wall.astype(np.uint8), small.shape[1::-1], interpolation=cv2.INTER_NEAREST) == 0
                small[hide] = small[hide] // 3 + np.array([90, 0, 90], np.uint8)
                h, w = small.shape[:2]
                row[2 : 2 + h, x : x + w] = small
                cv2.putText(row, f"{right:.2f}", (x + 2, 184), 0, 0.4, (0, 255, 255), 1)
                for q, part in enumerate((top, foot)):
                    y = 2
                    for share, *rgb in part[1] if part else []:
                        g = [int(255 * (1.055 * max(c, 0.0031) ** (1 / 2.4) - 0.055)) for c in rgb[::-1]]
                        e = y + max(2, int(share * 170))
                        row[y:e, x + w + 2 + q * 16 : x + w + 16 + q * 16] = g
                        y = e
                x += w + 42
            rows.append(row)
        cv2.imwrite(f"{out}/sheet-{page // 10}.jpg", np.vstack(rows), [1, 82])


main()
