"""Знімки телефона з указівниками: рамка, стрілка й номер кроку.

Запуск: pointers.py <тека зі знімками s0…s4.png> (1080×2280, див. android.sh)."""

import math
import pathlib
import sys

from PIL import Image, ImageDraw, ImageFont

OUT = pathlib.Path(__file__).resolve().parent.parent / "screenshots"
RED = (220, 38, 38)
FONT = ImageFont.truetype("DejaVuSans-Bold.ttf", 64)
# знімок → (файл, рамка навколо потрібного місця, центр кружка з номером)
STEPS = {
    "s0": ("shortcut-1-menu", (950, 74, 1074, 212), (800, 480)),
    "s1": ("shortcut-2-add", (366, 1472, 1056, 1590), (190, 1800)),
    "s2": ("shortcut-3-name", (800, 1243, 1022, 1359), (760, 1600)),
    "s3": ("shortcut-4-confirm", (455, 2056, 1040, 2196), (300, 1860)),
    "s4": ("shortcut-5-icon", (36, 160, 236, 412), (480, 640)),
}
src = pathlib.Path(sys.argv[1])
for n, (shot, (name, box, (cx, cy))) in enumerate(STEPS.items(), 1):
    img = Image.open(src / f"{shot}.png").convert("RGB")
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(box, 28, outline=RED, width=10)
    # Вістря — на найближчій до кружка точці рамки.
    tx, ty = min(max(cx, box[0] + 30), box[2] - 30), min(max(cy, box[1]), box[3])
    a = math.atan2(ty - cy, tx - cx)
    tx, ty = tx - 8 * math.cos(a), ty - 8 * math.sin(a)
    d.line((cx, cy, tx - 40 * math.cos(a), ty - 40 * math.sin(a)), fill=RED, width=16)
    d.polygon([(tx, ty)] + [(tx - 64 * math.cos(a + s), ty - 64 * math.sin(a + s)) for s in (0.45, -0.45)], fill=RED)
    d.ellipse((cx - 62, cy - 62, cx + 62, cy + 62), fill=RED, outline="white", width=8)
    d.text((cx, cy), str(n), font=FONT, fill="white", anchor="mm")
    img.resize((540, 1140), Image.LANCZOS).save(OUT / f"{name}.png", optimize=True)
    print("✓", name)
