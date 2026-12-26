"""System python: paints both cars. Atlas strips: seen from the left, seen from the right, seen from above, wing faces. Also the wet-tyre artwork."""
import numpy as np, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from config import BUILD, ROOT
T = os.path.join(BUILD, 'tex'); W = 4096; X0, X1 = -2.6, 3.2; S = W / (X1 - X0); HS, HT, HW = int(1.1 * S), int(1.8 * S), 320; HH = 2 * HS + HT + HW
FONTS = ['/System/Library/Fonts/Supplemental/Arial Black.ttf', '/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf', '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf']; font = lambda h, i=0: ImageFont.truetype(FONTS[i], int(h))
def stamp(img, text, cx, cy, h, col, i=0, rot=0, slant=0., track=0, wmax=None):
    f = font(h * 1.38, i); w = int(sum(f.getlength(c) + track for c in text)) + 20; m = Image.new('L', (w + 40, int(h * 2))); d = ImageDraw.Draw(m); x = 20
    for c in text: d.text((x, h), c, 255, f, anchor='lm'); x += f.getlength(c) + track
    m = m.transform(m.size, Image.AFFINE, (1, slant, -slant * h, 0, 1, 0), Image.BICUBIC); m = m.crop(m.getbbox())
    if wmax and m.width > wmax: m = m.resize((int(wmax), max(1, int(m.height * wmax / m.width))), Image.LANCZOS)
    if rot: m = m.rotate(rot, Image.BICUBIC, True)
    img.paste(col, (int(cx - m.width / 2), int(cy - m.height / 2)), m)
def car(k, main, deep, dark, line, white, num, name, sp):
    im = Image.new('RGB', (W, HH), dark); ss = 1
    def side(o, right):
        px = (lambda x: (x - X0) * S) if right else (lambda x: (X1 - x) * S); pz = lambda z: o + (1.1 - z) * S; lay = Image.new('RGB', (W, HS), dark); d = ImageDraw.Draw(lay); P = lambda *q: [(px(x), pz(z) - o) for x, z in q]
        d.polygon(P((3.2, 0), (3.2, 1.1), (-2.6, 1.1), (-2.6, .80), (-1.35, .70), (-.55, .475), (.10, .405), (.95, .375), (1.55, .36), (3.2, .10)), main)                       # colour above, bare carbon below
        d.polygon(P((-2.6, 1.1), (-1.28, 1.1), (-.62, .70), (-.05, .640), (-.52, .475), (-1.35, .70), (-2.6, .80)), deep)
        for w_, c, off in ((.020, white, 0), (.011, line, -.030)): q = np.array([(3.2, .10), (1.55, .36), (.95, .375), (.10, .405), (-.55, .475), (-1.35, .70), (-2.6, .80)]) + [0, off]; d.line(P(*q), c, int(w_ * S), 'curve')
        lay = lay.filter(ImageFilter.GaussianBlur(.7)); T_ = lambda t, x, z, h, c, **kw: stamp(lay, t, px(x), pz(z) - o, h * S, c, **kw)
        T_(sp[0], .33, .502, .118, white, wmax=1.02 * S, slant=.18); T_(sp[1], -.36, .835, .085, white, wmax=.56 * S, i=1); T_(str(num), -1.42, .762, .080, white, i=1); T_(sp[2], 1.42, .505, .052, white, wmax=.42 * S); T_(sp[3], -.62, .262, .060, white, wmax=.62 * S); T_(sp[4], .62, .690, .026, white); T_(sp[1], 1.95, .395, .034, white, wmax=.34 * S, i=1); T_(sp[5], .75, .30, .040, line, wmax=.42 * S)
        T_(sp[4], 2.58, .125, .050, white, wmax=.30 * S); T_(str(num), 2.53, .245, .085, white, i=1); T_(sp[2], -2.21, .80, .06, white, wmax=.40 * S); T_(sp[5], -2.21, .58, .034, line, wmax=.34 * S); im.paste(lay, (0, o))
    side(0, False); side(HS, True); o = 2 * HS; d = ImageDraw.Draw(im); px = lambda x: (x - X0) * S; py = lambda y: o + (.9 - y) * S; R = lambda *q: [(px(x), py(y)) for x, y in q]
    d.rectangle([0, o, W, o + HT], fill=main); d.polygon(R((-2.6, .9), (-1.3, .9), (-.62, .30), (-.62, -.30), (-1.3, -.9), (-2.6, -.9)), deep)
    for s in (1, -1): d.polygon(R((.95, .9 * s), (-.1, .9 * s), (-1.2, .50 * s), (-.5, .44 * s), (.95, .60 * s)), deep); d.line(R((.95, .60 * s), (-.5, .44 * s), (-1.2, .50 * s)), white, int(.014 * S)); d.line(R((3.05, .035 * s), (1.9, .11 * s), (1.12, .20 * s)), white, int(.012 * S))
    d.polygon(R((3.2, .03), (1.9, .10), (1.12, .19), (1.12, -.19), (1.9, -.10), (3.2, -.03)), deep); T_ = lambda t, x, y, h, c, **kw: stamp(im, t, px(x), py(y), h * S, c, rot=90, **kw)
    T_(str(num), 2.22, 0, .15, white, i=1); T_(sp[1], 1.90, 0, .034, white, wmax=.19 * S); T_(sp[2], 1.74, 0, .028, white, wmax=.22 * S); T_(sp[4], 1.60, 0, .026, white, wmax=.24 * S); T_(sp[0], 2.72, 0, .024, white, wmax=.13 * S)
    for s in (1, -1): T_(sp[0], 2.62, .54 * s, .085, white, wmax=.62 * S)
    o += HT; d.rectangle([0, o, W, HH], fill=deep); d.rectangle([0, o, int(1.0 * S), o + 300], fill=deep); d.rectangle([int(1.0 * S), o, int(2.0 * S), o + 300], fill=deep)
    stamp(im, sp[0], .5 * S, o + 105, .105 * S, white, wmax=.80 * S); stamp(im, sp[2], .5 * S, o + 245, .060 * S, white, wmax=.6 * S); stamp(im, sp[1], 1.5 * S, o + 105, .115 * S, white, wmax=.74 * S); stamp(im, sp[4], 1.5 * S, o + 245, .06 * S, white, wmax=.6 * S)
    im.save(os.path.join(T, f'livery_{k}.png')); return im
def tyre():
    w, h = 4096, 1024; c = Image.new('RGB', (w, h), (9, 9, 10)); b = Image.new('L', (w, h), 255); d = ImageDraw.Draw(b); B = (28, 92, 214); f = font(66, 1); dc = ImageDraw.Draw(c)
    for v in (.137, .863):
        for q in range(3):
            a = q * w / 3; dc.rectangle([a + 560, v * h - 9, a + w / 3 - 60, v * h + 9], fill=B); t = Image.new('L', (500, 84)); ImageDraw.Draw(t).text((250, 42), 'KYROS', 255, f, anchor='mm'); t = t.rotate(180) if v < .5 else t; t = t.transpose(Image.FLIP_LEFT_RIGHT) if v < .5 else t; c.paste((205, 208, 212), (int(a + 40), int(v * h - 42)), t)
    n = 58
    for i in range(-1, n + 1):          # wet tread: chevrons with sipes, two water channels
        a = i * w / n
        for s in (1, -1): y = lambda q: h / 2 + s * q * h; d.line([(a, y(.012)), (a + 34, y(.11)), (a + 92, y(.225)), (a + 104, y(.29))], 0, 17, 'curve'); d.line([(a + 40, y(.05)), (a + 78, y(.155))], 40, 8)
    for v in (.415, .585): d.rectangle([0, v * h - 11, w, v * h + 11], fill=0)
    c.save(os.path.join(T, 'tyre_col.png')); b.filter(ImageFilter.GaussianBlur(1.6)).save(os.path.join(T, 'tyre_hgt.png'))
if __name__ == '__main__':
    car('B', (236, 84, 6), (20, 21, 26), (9, 10, 12), (60, 150, 255), (240, 240, 236), 22, 'WHITFIELD', ('BRAVANTE', 'KYROS', 'HELIONIX', 'OSTRAVIA', 'NORDVAL', 'LUMEN')); car('A', (0, 146, 130), (12, 20, 27), (8, 10, 12), (206, 224, 60), (236, 242, 240), 11, 'LINDQVIST', ('OSTRAVIA', 'KYROS', 'NORDVAL', 'TARNWICK', 'CASSIEL', 'HELIONIX')); tyre(); print('LIVERY ok', W, HH)
