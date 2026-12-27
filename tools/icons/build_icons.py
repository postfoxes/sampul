"""Draws the Sampul icon (a cover wrapped in an obi) as SVG and PNG. Usage: python tools/icons/build_icons.py"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[2] / 'app' / 'icons'
INK, PAPER, OBI = '#14181d', '#eef1f3', '#c22f22'
COVER = (146, 91, 366, 421)          # 2:3 book cover on a 512 grid
BAND = (130, 286, 382, 366)          # the paper strip wraps past both edges


def draw(size, rounded):
    k = 4 * size / 512
    im = Image.new('RGBA', (size * 4, size * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = lambda box: [v * k for v in box]
    if rounded:
        d.rounded_rectangle(s((0, 0, 512, 512)), 112 * k, fill=INK)
    else:
        d.rectangle(s((0, 0, 512, 512)), fill=INK)
    d.rounded_rectangle(s(COVER), 8 * k, fill=PAPER)
    d.rectangle(s(BAND), fill=OBI)
    return im.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for n in (192, 512):
    draw(n, True).save(OUT / f'icon-{n}.png')
    draw(n, False).save(OUT / f'icon-maskable-{n}.png')
rect = lambda b, fill, r=0: f'<rect x="{b[0]}" y="{b[1]}" width="{b[2]-b[0]}" height="{b[3]-b[1]}" rx="{r}" fill="{fill}"/>'
(OUT / 'icon.svg').write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
    + rect((0, 0, 512, 512), INK, 112) + rect(COVER, PAPER, 8) + rect(BAND, OBI) + '</svg>\n', encoding='utf-8')
