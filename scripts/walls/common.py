"""What the steps that look at walls in open street photos share."""

import json, math, os, time, urllib.request
from collections import defaultdict

import cv2
import numpy as np
from scipy.spatial import cKDTree

SINCE, FAR, SLANT, MOST = 201700, 32, math.cos(math.radians(68)), 6
EYE = 2.0  # how high a camera is above the street, m
# what is in a photo, as the file look.tar tells it
OTHER, WALL, PANE, SKY, GREEN, GROUND = range(6)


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


def ask(url, secret=True):
    for k in range(5):
        try:
            head = {"authorization": "OAuth " + os.environ["MAPILLARY_TOKEN"]} if secret else {}
            return urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=40).read()
        except Exception as e:
            if getattr(e, "code", 0) in (400, 404) or k == 4:
                raise
            time.sleep(2**k)


def fetch(pic):
    """A photo, and how its camera was held. None if Mapillary could not work that out."""
    info = json.loads(
        ask(f"https://graph.mapillary.com/{pic}?fields=thumb_1024_url,creator,computed_rotation,camera_type,camera_parameters")
    )
    if "thumb_1024_url" not in info or "computed_rotation" not in info:
        return None
    img = cv2.imdecode(np.frombuffer(ask(info["thumb_1024_url"], False), np.uint8), cv2.IMREAD_COLOR)
    return img, info


def project(P, info, w, h):
    """Points in metres east, north, up from the camera, to pixels (as OpenSfM does it)."""
    R, _ = cv2.Rodrigues(np.array(info["turn"], float))
    c = P @ R.T
    x, y, z = c[..., 0], c[..., 1], c[..., 2]
    kind = info.get("kind")
    if kind in ("spherical", "equirectangular"):
        lon, lat = np.arctan2(x, z), np.arctan2(-y, np.hypot(x, z))
        return (lon / (2 * np.pi) + 0.5) * w, (0.5 - lat / np.pi) * h
    f, k1, k2 = (list(info.get("lens") or []) + [0, 0, 0])[:3]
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
