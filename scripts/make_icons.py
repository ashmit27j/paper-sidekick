"""Generate the toolbar/store icons: a filled dark circle with a white tick."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

out = Path(sys.argv[1] if len(sys.argv) > 1 else "icons")
out.mkdir(parents=True, exist_ok=True)

FILL = (28, 28, 28, 255)
EDGE = (90, 90, 90, 255)   # faint rim so the circle still reads on dark toolbars
TICK = (255, 255, 255, 255)

for size in (16, 32, 48, 128):
    s = size * 8  # draw large, then downsample for smooth edges
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = s * 0.03
    d.ellipse([pad, pad, s - pad, s - pad], fill=EDGE)
    rim = s * 0.035
    d.ellipse([pad + rim, pad + rim, s - pad - rim, s - pad - rim], fill=FILL)
    w = round(s * (0.11 if size <= 16 else 0.095))
    pts = [(s * 0.30, s * 0.52), (s * 0.44, s * 0.66), (s * 0.71, s * 0.37)]
    d.line(pts, fill=TICK, width=w, joint="curve")
    r = w / 2
    for x, y in (pts[0], pts[-1]):  # round caps
        d.ellipse([x - r, y - r, x + r, y + r], fill=TICK)
    img.resize((size, size), Image.LANCZOS).save(out / f"icon{size}.png")

print("icons written to", out)
