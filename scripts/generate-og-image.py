#!/usr/bin/env python3
"""Deterministic SadaFM OG/Twitter card (1200x630), Ocean & Coral Expressive.

No AI-generated imagery: drawn with PIL from design tokens.
Run: python3 scripts/generate-og-image.py
"""
from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
SURFACE = (245, 250, 250)
INK = (16, 24, 25)
TEAL = (0, 106, 112)
AQUA = (185, 239, 240)
ON_AQUA = (0, 54, 58)
CORAL = (255, 219, 209)
ON_CORAL = (118, 56, 42)
LAVENDER = (232, 221, 255)
ON_LAVENDER = (77, 61, 116)
MUTED = (64, 84, 86)

SANS = "/usr/share/fonts/truetype/noto/NotoSans-{}.ttf"
ARABIC = "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf"


def font(weight, size):
    return ImageFont.truetype(SANS.format(weight), size)


def blob(base, xy, text, fill, ink, angle, size=44, arabic=False):
    f = ImageFont.truetype(ARABIC, size) if arabic else font("Bold", size)
    pad_x, pad_y = 34, 20
    tmp = Image.new("RGBA", (10, 10), (0, 0, 0, 0))
    box = ImageDraw.Draw(tmp).textbbox((0, 0), text, font=f)
    w, h = box[2] - box[0] + pad_x * 2, box[3] - box[1] + pad_y * 2
    layer = Image.new("RGBA", (w + 8, h + 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # Expressive corner relationship: one tight corner, three large.
    d.rounded_rectangle([4, 4, w + 4, h + 4], radius=h // 2, fill=fill)
    d.rectangle([4, 4, 4 + h // 2, 4 + h // 2], fill=fill)
    d.text((pad_x - box[0] + 4, pad_y - box[1] + 4), text, font=f, fill=ink)
    base.alpha_composite(layer.rotate(angle, expand=True, resample=Image.BICUBIC), xy)


img = Image.new("RGBA", (W, H), SURFACE)
d = ImageDraw.Draw(img)

# Soft tonal washes (flat token colors, no gradients).
d.ellipse([820, -260, 1420, 340], fill=(231, 240, 240))
d.ellipse([-220, 420, 320, 900], fill=(231, 240, 240))

# Logo mark: rendered from the canonical brand asset, exact rects/colors.
import xml.etree.ElementTree as ET

mark = ET.parse("public/brand/SadaFM-mark.svg").getroot()
vb = [float(v) for v in mark.get("viewBox").split()]
scale = 62 / vb[3]
for rect in mark.iter("{http://www.w3.org/2000/svg}rect"):
    x, y = float(rect.get("x")), float(rect.get("y"))
    w_r, h_r, rx = float(rect.get("width")), float(rect.get("height")), float(rect.get("rx"))
    fill = tuple(int(rect.get("fill")[i:i + 2], 16) for i in (1, 3, 5))
    d.rounded_rectangle(
        [72 + x * scale, 72 + y * scale, 72 + (x + w_r) * scale, 72 + (y + h_r) * scale],
        radius=rx * scale, fill=fill)
word_x = 72 + vb[2] * scale + 22
d.text((word_x, 78), "Sada", font=font("Bold", 44), fill=INK)
w = d.textlength("Sada", font=font("Bold", 44))
d.text((word_x + w + 1, 78), "FM", font=font("Medium", 44), fill=INK)

# Eyebrow pill.
eyebrow = "LIVE ROOMS  ·  DROP-IN VOICE ROOMS"
ef = font("Bold", 25)
ew = d.textlength(eyebrow, font=ef)
d.rounded_rectangle([72, 196, 72 + ew + 76, 196 + 54], radius=27, fill=AQUA)
d.ellipse([96, 214, 114, 232], fill=TEAL)
d.text((128, 209), eyebrow, font=ef, fill=ON_AQUA)

# Headline + lead.
d.text((72, 282), "Learn a language", font=font("Regular", 76), fill=INK)
d.text((72, 366), "by talking.", font=font("Bold", 76), fill=TEAL)
d.text((72, 472), "Listen in first, and talk when you're ready.", font=font("Medium", 33), fill=MUTED)
d.text((72, 548), "Voice only  ·  No camera  ·  No pressure", font=font("Bold", 27), fill=INK)
site = "sadafm.com"
d.text((W - 72 - d.textlength(site, font=font("Bold", 27)), 548), site, font=font("Bold", 27), fill=TEAL)

# Greeting blobs, right rail.
blob(img, (880, 120), "Hello!", AQUA, ON_AQUA, 5)
blob(img, (800, 238), "Bonjour.", LAVENDER, ON_LAVENDER, -4)
blob(img, (905, 356), "¡Hola!", CORAL, ON_CORAL, 4)
blob(img, (815, 462), "مرحبا", AQUA, ON_AQUA, -5, arabic=True)

# Wave mark.
cx, cy, r = 760, 150, 52
d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=TEAL)
for i, h in enumerate([22, 44, 62, 36, 18]):
    x = cx - 32 + i * 16
    d.rounded_rectangle([x, cy - h // 2, x + 8, cy + h // 2], radius=4, fill=AQUA)

img.convert("RGB").save("public/og-image-v3.png", optimize=True)
print("Wrote public/og-image-v3.png 1200x630")
