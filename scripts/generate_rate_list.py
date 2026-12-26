#!/usr/bin/env python3
"""Generate the sample printed rate list used by the Document AI demo."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "public" / "demo" / "rate-list.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

W, H = 900, 1240
bg = (252, 249, 240)
ink = (24, 34, 28)
muted = (95, 102, 92)
accent = (18, 59, 44)
gold = (243, 197, 80)

img = Image.new("RGB", (W, H), bg)
d = ImageDraw.Draw(img)

FONT_DIR = "/usr/share/fonts/truetype/dejavu"
def font(name, size):
    candidates = [
        f"{FONT_DIR}/{name}.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()

bold = lambda s: font("DejaVuSans-Bold", s)
regular = lambda s: font("DejaVuSans", s)

# Page border
d.rectangle([28, 28, W - 28, H - 28], outline=ink, width=4)

# Header band
d.rectangle([28, 28, W - 28, 190], fill=accent)
d.text((64, 68), "SHARMA KIRANA STORE", font=bold(38), fill=(255, 252, 245))
d.text((64, 124), "RATE LIST  ·  December 2026", font=regular(25), fill=(243, 197, 80))

# Sub header
d.text((64, 226), "Item", font=bold(22), fill=muted)
d.text((560, 226), "Unit", font=bold(22), fill=muted)
d.text((720, 226), "Rate (Rs)", font=bold(22), fill=muted)
d.line([64, 262, W - 64, 262], fill=ink, width=3)

items = [
    ("Glucon-D 200g", "pack", "45"),
    ("Dairy Milk 40g", "pack", "20"),
    ("Phenyl 1L", "pack", "65"),
    ("Britannia Good Day 200g", "pack", "32"),
    ("Maggi Noodles 70g", "pack", "14"),
    ("Amul Butter 100g", "pack", "58"),
    ("Sona Masuri Rice loose", "kg", "58"),
    ("Tata Tea 250g", "pack", "145"),
    ("Amul Ghee 500ml", "pack", "315"),
    ("Surf Excel 500g", "pack", "56"),
]

y = 286
for idx, (name, unit, rate) in enumerate(items):
    if idx % 2 == 0:
        d.rectangle([52, y - 8, W - 52, y + 54], fill=(244, 239, 226))
    d.text((70, y), f"{idx + 1:02d}", font=regular(22), fill=muted)
    d.text((126, y), name, font=bold(25), fill=ink)
    d.text((570, y), unit, font=regular(24), fill=ink)
    d.text((732, y), rate, font=bold(25), fill=accent)
    y += 68

# Footer
d.line([64, H - 190, W - 64, H - 190], fill=ink, width=2)
d.text((64, H - 166), "Prices inclusive of all taxes. Valid till 31 Dec 2026.", font=regular(21), fill=muted)
d.text((64, H - 126), "For home delivery, send a voice note on WhatsApp.", font=regular(21), fill=muted)
d.text((64, H - 86), "Thank you  ·  Dhanyavaad", font=bold(22), fill=accent)

# Small gold sticker
d.rounded_rectangle([W - 238, 64, W - 64, 150], radius=14, fill=gold, outline=ink, width=3)
d.text((W - 214, 86), "FRESH LIST", font=bold(24), fill=ink)
d.text((W - 208, 118), "26 Dec 2026", font=regular(18), fill=ink)

img.save(OUT, "PNG")
print("wrote", OUT, img.size)
