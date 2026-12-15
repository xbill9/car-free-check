"""Textless cover: someone waiting at a bus stop at dusk, the bus far down an empty road.

Drawn at 2x and downsampled; writes cover-builder.<hash>.jpg (1200x675) and cover-devto.<hash>.jpg (1376x578) beside this file.
"""
import hashlib
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H = 2400, 1350
NAVY, SLATE, ORANGE, PAPER, INK = (16, 28, 52), (52, 74, 110), (240, 140, 50), (244, 238, 226), (10, 16, 30)

img = Image.new("RGB", (W, H))
d = ImageDraw.Draw(img)
for y in range(H):  # dusk sky: navy at the top to slate at the horizon
    t = min(1, y / (H * 0.62))
    d.line([(0, y), (W, y)], fill=tuple(int(NAVY[i] + (SLATE[i] - NAVY[i]) * t) for i in range(3)))

d.ellipse([1780, 170, 1980, 370], fill=PAPER)  # moon
for x, y in [(300, 160), (620, 280), (980, 120), (1300, 240), (1560, 90), (2200, 300), (2080, 520), (420, 480)]:
    d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=PAPER)

horizon = 840
d.polygon([(0, horizon), (W, horizon), (W, H), (0, H)], fill=(28, 40, 66))  # ground
d.polygon([(1150, horizon), (1290, horizon), (2400, H), (300, H)], fill=(38, 52, 82))  # road to a vanishing point
for i in range(7):  # centre dashes, shrinking toward the horizon
    t0, t1 = (i / 7) ** 1.8, ((i + 0.45) / 7) ** 1.8
    y0, y1 = horizon + (H - horizon) * t0, horizon + (H - horizon) * t1
    x0, x1 = 1220 + 130 * t0, 1220 + 130 * t1
    w0, w1 = 3 + 14 * t0, 3 + 14 * t1
    d.polygon([(x0 - w0, y0), (x0 + w0, y0), (x1 + w1, y1), (x1 - w1, y1)], fill=PAPER)

# the bus, small and far away, headlights on
d.rounded_rectangle([1176, 792, 1266, 846], 8, fill=PAPER)
d.rectangle([1186, 802, 1256, 820], fill=SLATE)
for cx in (1190, 1252):
    d.ellipse([cx - 7, 832, cx + 7, 846], fill=ORANGE)

glow = Image.new("RGB", (W, H), (0, 0, 0))  # streetlight glow over the shelter
ImageDraw.Draw(glow).ellipse([180, 420, 1000, 1240], fill=(120, 70, 20))
img = ImageChops.add(img, glow.filter(ImageFilter.GaussianBlur(160)))
d = ImageDraw.Draw(img)

d.rectangle([236, 400, 252, 1120], fill=INK)  # streetlight pole and lamp
d.rounded_rectangle([200, 380, 330, 412], 10, fill=INK)
d.ellipse([280, 404, 320, 430], fill=ORANGE)

d.rectangle([420, 700, 900, 730], fill=INK)  # shelter roof, posts, glass, bench
for x in (440, 870):
    d.rectangle([x, 730, x + 16, 1120], fill=INK)
d.rectangle([456, 740, 870, 1040], fill=(70, 92, 128))
d.rectangle([520, 980, 820, 1000], fill=INK)
for x in (540, 790):
    d.rectangle([x, 1000, x + 10, 1060], fill=INK)

# the person standing beside the shelter, looking down the road
px = 1010
d.ellipse([px - 34, 830, px + 34, 898], fill=PAPER)
d.rounded_rectangle([px - 46, 900, px + 46, 1060], 30, fill=ORANGE)
d.rounded_rectangle([px - 74, 916, px - 36, 1030], 16, fill=SLATE)  # backpack
d.rectangle([px - 34, 1050, px - 8, 1130], fill=INK)
d.rectangle([px + 8, 1050, px + 34, 1130], fill=INK)

here = Path(__file__).parent


def save(im, size, stem):
    """Resize, save, and name the file by its bytes."""
    tmp = here / f"{stem}.jpg"
    im.resize(size, Image.LANCZOS).save(tmp, quality=90)
    final = here / f"{stem}.{hashlib.sha256(tmp.read_bytes()).hexdigest()[:8]}.jpg"
    tmp.rename(final)
    print(f"wrote {final.name}  {size[0]}x{size[1]}  {final.stat().st_size // 1024} KB")


save(img, (1200, 675), "cover-builder")  # Builder Center upload, 16:9
band = round(W * 578 / 1376)  # dev.to shows a 2.381:1 centre crop; author at that ratio
top = (H - band) // 2
save(img.crop((0, top, W, top + band)), (1376, 578), "cover-devto")
