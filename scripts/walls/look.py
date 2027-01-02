"""Step 1: tells for the photos near the fronts of the city what is wall, window, sky, tree and street in them.

Usage: MAPILLARY_TOKEN=... python scripts/walls/look.py <fronts.json> <views.json> <out folder> [part/parts]

Writes look.tar with a small picture of numbers for every photo (see common.py) and cameras.json.
"""

import io, json, os, sys, tarfile, time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
from common import GREEN, GROUND, PANE, SKY, WALL, choose, fetch
from transformers import AutoImageProcessor, UperNetForSemanticSegmentation

# open, MIT; it names things in the words of ADE20K
MODEL = "openmmlab/upernet-convnext-tiny"
KIND = np.zeros(150, np.uint8)
for kind, ids in {WALL: (0, 1, 25, 48, 42), PANE: (8, 18, 63), SKY: (2,), GREEN: (4, 9, 17, 66, 72), GROUND: (6, 11, 13, 52, 3)}.items():
    KIND[list(ids)] = kind

fronts, views = (json.load(open(p)) for p in sys.argv[1:3])
out = sys.argv[3]
part, parts = (int(q) for q in (sys.argv[4] if len(sys.argv) > 4 else "0/1").split("/"))
os.makedirs(out, exist_ok=True)
pics = sorted({v[0] for _, take in choose(fronts, views["list"]) for v in take})
print(len(pics), "photos")
pics = pics[part::parts]
read, net = AutoImageProcessor.from_pretrained(MODEL), UperNetForSemanticSegmentation.from_pretrained(MODEL).eval()
cameras, wrong, began = {}, defaultdict(int), time.time()


def load(pic):
    try:
        return pic, fetch(pic)
    except Exception as e:
        return pic, type(e).__name__


with ThreadPoolExecutor(8) as pool, tarfile.open(f"{out}/look.tar", "w") as box:
    ahead, rest, k = deque(), iter(pics), 0
    while True:
        while len(ahead) < 30 and (pic := next(rest, None)):
            ahead.append(pool.submit(load, pic))
        if not ahead:
            break
        pic, got = ahead.popleft().result()
        k += 1
        if k % 100 == 0:
            print(k, "of", len(pics), round(time.time() - began), "s")
        if not isinstance(got, tuple):
            wrong[str(got)] += 1
            continue
        img, info = got
        h, w = img.shape[:2]
        x = read(images=cv2.cvtColor(img, cv2.COLOR_BGR2RGB), size={"shortest_edge": 512}, return_tensors="pt")
        with torch.inference_mode():
            a = net(**x).logits
            a = torch.nn.functional.interpolate(a.float(), (h // 2, w // 2), mode="bilinear")[0].argmax(0).numpy()
        data = cv2.imencode(".png", KIND[a], [cv2.IMWRITE_PNG_COMPRESSION, 9])[1].tobytes()
        q = tarfile.TarInfo(f"{pic}.png")
        q.size = len(data)
        box.addfile(q, io.BytesIO(data))
        cameras[pic] = {
            "turn": info["computed_rotation"],
            "kind": info.get("camera_type"),
            "lens": info.get("camera_parameters"),
            "by": info.get("creator", {}).get("username", "?"),
            "size": [w, h],
        }
json.dump(cameras, open(f"{out}/cameras.json", "w"))
print(len(cameras), "photos, failed:", dict(wrong))
