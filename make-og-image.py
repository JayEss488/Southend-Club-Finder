#!/usr/bin/env python3
"""Generates og-image.png (1200x630) - the preview card shown when the site is
shared on Facebook, WhatsApp, Twitter/X or Slack. Run again if the club count
or wording changes:  python3 make-og-image.py
"""

import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.abspath(__file__))
W, H = 1200, 630
BG = "#f5ead8"
TEXT = "#201e1d"
ACCENT = "#2b7897"
ACCENT_200 = "#c9e3ee"
ACCENT_2_200 = "#e1eecc"

F = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"
bold = lambda s: ImageFont.truetype(F % "-Bold", s)
book = lambda s: ImageFont.truetype(F % "", s)

clubs = json.load(open(os.path.join(ROOT, "clubs.json"), encoding="utf-8"))

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img, "RGBA")

# Soft decorative circles, echoing the site's hero
d.ellipse([W - 300, -160, W + 190, 330], fill=ACCENT_200 + "cc")
d.ellipse([W - 200, 300, W - 20, 480], fill=ACCENT_2_200 + "dd")
d.ellipse([-120, H - 190, 130, H + 60], fill=ACCENT_200 + "88")

PAD = 84


def wrap(draw, text, font, max_w):
    words, lines, cur = text.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=font) <= max_w:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


# Brand line
d.text((PAD, 72), "SOUTHEND", font=bold(26), fill=ACCENT)
bw = d.textlength("SOUTHEND", font=bold(26))
d.text((PAD + bw + 10, 72), "CLUB & GROUP FINDER", font=book(26), fill=TEXT)
d.line([(PAD, 118), (PAD + 96, 118)], fill=ACCENT, width=5)

# Headline
f = bold(60)
y = 186
for line in wrap(d, "Southend social clubs and community groups, in one place.", f, 800):
    d.text((PAD, y), line, font=f, fill=TEXT)
    y += 76

# Strapline
d.text((PAD, y + 22),
       "For kids, families and grown-ups looking to meet people.",
       font=book(30), fill="#645c50")

# Footer pills
pills = [f"{len(clubs)} local clubs", "Free to use", "Community-run"]
x = PAD
for p in pills:
    tw = d.textlength(p, font=book(24))
    d.rounded_rectangle([x, H - 118, x + tw + 52, H - 60], radius=29,
                        fill="#ffffff", outline=ACCENT_200, width=2)
    d.text((x + 26, H - 103), p, font=book(24), fill=ACCENT)
    x += tw + 52 + 16

img.save(os.path.join(ROOT, "og-image.png"), optimize=True)
print("Wrote og-image.png (%dx%d)" % (W, H))
