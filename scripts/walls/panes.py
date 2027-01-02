"""Finds the windows and doors in the fronts, in sharper photos than the ones the colours come from.

Usage: MAPILLARY_TOKEN=... python scripts/walls/panes.py <folder of the branch walls> <folder of the branch walls-look> <out> [part/parts]

Writes panes.json: for every front and photo the boxes [what, score, left, right, low, high, colour of its edge, colour inside].
Left and right in metres from the middle of the front, low and high from the street. No picture is kept, except
some to look at: sheet.jpg, with everything that is no wall made black.
"""

import glob, json, os, sys, tarfile, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
from common import PANE, WALL, fetch
from cut import straight
from PIL import Image
from transformers import AutoModelForZeroShotObjectDetection, AutoProcessor

MODEL = "IDEA-Research/grounding-dino-tiny"  # Apache 2.0
ASK = "window. door. shop window. garage door. balcony. awning."
PX, EDGE, TOP = 40, 1.0, 18

walls, look, out = sys.argv[1:4]
part, parts = (int(q) for q in (sys.argv[4] if len(sys.argv) > 4 else "0/1").split("/"))
os.makedirs(out, exist_ok=True)
seen, places = json.load(open(f"{walls}/seen.json")), json.load(open(f"{walls}/places.json"))
fronts = seen["fronts"]
by = defaultdict(list)
for i, pic, ride, far, right, pano, wrong, _, loose in seen["seen"]:
    if right >= 0.3 and wrong < 0.15 and loose < 5:
        by[pic].append((i, pano))
pics = sorted(by)[part::parts]
cameras, maps = {}, {}
for p in sorted(glob.glob(f"{look}/part-*")):
    cameras |= json.load(open(f"{p}/cameras.json"))
    with tarfile.open(f"{p}/look.tar") as box:
        for q in box:
            if q.name[:-4] in by:
                maps[q.name[:-4]] = box.extractfile(q).read()
print(len(by), "photos,", sum(map(len, by.values())), "pieces; here", len(pics))
LIN = (np.arange(256) / 255) ** 2.2
read, net = AutoProcessor.from_pretrained(MODEL), AutoModelForZeroShotObjectDetection.from_pretrained(MODEL).eval()


def load(pic):
    try:
        img, _ = fetch(pic, "thumb_original_url" if by[pic][0][1] else "thumb_2048_url")
        if img.shape[1] > 8192:
            img = cv2.resize(img, (8192, 8192 * img.shape[0] // img.shape[1]), interpolation=cv2.INTER_AREA)
        return pic, img
    except Exception as e:
        return pic, type(e).__name__


def mean(flat, a, b, c, d):
    q = flat[max(0, c) : max(0, d), max(0, a) : max(0, b)].reshape(-1, 3)
    return q if len(q) else np.zeros((1, 3), np.uint8)


def boxes(flat, f):
    """What the model sees, in metres, with the colour of the frame and of what is in it."""
    im = Image.fromarray(cv2.cvtColor(flat, cv2.COLOR_BGR2RGB))
    x = read(images=im, text=ASK, size={"shortest_edge": 480, "longest_edge": 800}, return_tensors="pt")
    with torch.inference_mode():
        y = net(**x)
    got = read.post_process_grounded_object_detection(y, x.input_ids, threshold=0.22, text_threshold=0.2, target_sizes=[im.size[::-1]])[0]
    res = []
    for (a, c, b, d), score, what in zip(got["boxes"].tolist(), got["scores"].tolist(), got.get("text_labels", got["labels"])):
        a, b, c, d = (int(round(v)) for v in (a, b, c, d))
        t, g = max(2, PX // 12), 1
        ring = np.concatenate(
            [mean(flat, a + g, a + g + t, c, d), mean(flat, b - g - t, b - g, c, d), mean(flat, a, b, c + g, c + g + t), mean(flat, a, b, d - g - t, d - g)]
        )
        col = lambda q: [round(float(v), 3) for v in np.median(LIN[q], 0)[::-1]]
        m, h = flat.shape[1] / 2, flat.shape[0]
        res.append([what, round(score, 2), *(round(v, 2) for v in ((a - m) / PX, (b - m) / PX, (h - d) / PX, (h - c) / PX)), col(ring), col(mean(flat, a + (b - a) // 4, b - (b - a) // 4, c + (d - c) // 4, d - (d - c) // 4))])
    return res


found, rows, began = [], [], time.time()
with ThreadPoolExecutor(4) as pool:
    for k, (pic, img) in enumerate(pool.map(load, pics)):
        if k % 50 == 0:
            print(k, "of", len(pics), len(found), round(time.time() - began), "s", flush=True)
        if isinstance(img, str) or pic not in maps:
            continue
        what = cv2.imdecode(np.frombuffer(maps[pic], np.uint8), cv2.IMREAD_UNCHANGED)
        for i, _ in by[pic]:
            f = fronts[str(i)]
            flat, wall, ok = straight(f, places[pic], img, what, cameras[pic], PX, EDGE, TOP)
            if wall.mean() < 0.2:
                continue
            res = boxes(flat, f)
            shine = LIN[flat[wall]] @ [0.07, 0.72, 0.21]
            white = np.median(LIN[flat[wall]][shine >= np.percentile(shine, 95)], 0)[::-1]
            # where one could see the wall, in squares of half a metre
            seen_ = cv2.resize(wall.astype(np.float32), (max(1, wall.shape[1] * 2 // PX), max(1, wall.shape[0] * 2 // PX)), interpolation=cv2.INTER_AREA)
            found.append([i, pic, [round(float(v), 3) for v in white], ["".join("1" if v > 0.5 else "0" for v in r) for r in seen_], res])
            if len(rows) < 70 and len(found) % 7 == 0:
                show = np.where(wall[..., None], flat, 0).astype(np.uint8)
                for what_, score, a, b, c, d, *_ in res:
                    m, h = show.shape[1] / 2, show.shape[0]
                    color = {"window": (0, 255, 255), "door": (80, 80, 255)}.get(what_, (255, 120, 0))
                    cv2.rectangle(show, (int(a * PX + m), int(h - d * PX)), (int(b * PX + m), int(h - c * PX)), color, 2)
                s = 260 / show.shape[0]
                show = cv2.resize(show, (min(380, int(show.shape[1] * s)), 260), interpolation=cv2.INTER_AREA)
                rows.append(show)
json.dump(found, open(f"{out}/panes.json", "w"))
sheet, line, x = [], np.zeros((264, 1800, 3), np.uint8), 0
for r in rows:
    if x + r.shape[1] > 1800:
        sheet.append(line)
        line, x = np.zeros((264, 1800, 3), np.uint8), 0
    line[:260, x : x + r.shape[1]] = r
    x += r.shape[1] + 4
cv2.imwrite(f"{out}/sheet.jpg", np.vstack(sheet + [line]), [1, 84])
