"""Generated textures: ad boards, rain-ripple normal loop, wheel-track lookup, finish banner, paint. No third-party art."""
import numpy as np, cv2, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from config import *
from PIL import Image, ImageDraw, ImageFont
T = os.path.join(BUILD, 'tex'); os.makedirs(T, exist_ok=True)
FD = os.path.join(ROOT, '..', 'public/assets/fonts')
def font(sz, bold=True):
    d = os.path.join(FD, 'titillium-bold' if bold else 'titillium')
    f = [os.path.join(r, x) for r, _, fs in os.walk(d) for x in fs if x.lower().endswith(('.ttf', '.otf'))]
    return ImageFont.truetype(sorted(f)[0], sz)
def boards():
    ads = [('NORDVAL', (8, 26, 74), (240, 244, 250)), ('KYROS  TYRES', (232, 190, 20), (18, 18, 18)), ('HELIONIX', (4, 92, 70), (236, 250, 240)), ('TARNWICK BANK', (238, 238, 236), (150, 18, 34)),
           ('OSTRAVIA', (170, 20, 30), (250, 246, 240)), ('LUMEN MOTORSPORT', (26, 30, 38), (170, 220, 255)), ('BRAVANTE', (244, 112, 20), (20, 16, 12)), ('CASSIEL AIR', (12, 60, 130), (250, 214, 90))]
    im = Image.new('RGB', (2048, 256 * 8)); d = ImageDraw.Draw(im)
    for i, (t, bg, fg) in enumerate(ads):
        y = i * 256; d.rectangle([0, y, 2048, y + 256], fill=bg); f = font(170); w = d.textlength(t, font=f)
        x = (2048 - w) / 2 + 60; d.text((x, y + 128), t, font=f, fill=fg, anchor='lm')
        k = i % 4; cx, cy = x - 130, y + 128
        if k == 0: d.polygon([(cx - 70, cy + 60), (cx, cy - 70), (cx + 70, cy + 60), (cx, cy + 10)], fill=fg)
        if k == 1: d.ellipse([cx - 66, cy - 66, cx + 66, cy + 66], outline=fg, width=24)
        if k == 2: [d.line([(cx, cy), (cx + 70 * np.cos(a), cy + 70 * np.sin(a))], fill=fg, width=16) for a in np.arange(0, 6.28, .785)]
        if k == 3: d.rectangle([cx - 60, cy - 60, cx + 60, cy + 60], fill=fg); d.rectangle([cx - 26, cy - 26, cx + 26, cy + 26], fill=bg)
        d.rectangle([0, y, 2047, y + 3], fill=tuple(int(c * .6) for c in bg))
    im.save(T + '/boards.png')
    b = Image.new('RGB', (4096, 256), (12, 12, 14)); d = ImageDraw.Draw(b)
    for x in range(0, 4096, 64):
        for y in range(0, 256, 64):
            if (x // 64 + y // 64) % 2 and not 1100 < x < 2930: d.rectangle([x, y, x + 63, y + 63], fill=(245, 245, 245))
    d.rectangle([1088, 0, 2944, 256], fill=(16, 18, 26)); d.text((2016, 124), 'GRAN PREMIO DELLA NOTTE', font=font(150), fill=(245, 245, 245), anchor='mm'); b.save(T + '/banner.png')
def ripples(n=512, frames=50, size=1.6, drops=420):
    """Tileable, looping raindrop rings on a water film; stored as OpenGL normal maps."""
    d = T + '/ripple'; os.makedirs(d, exist_ok=True); rng = np.random.default_rng(3)
    p = rng.random((drops, 2)); t0 = rng.random(drops); amp = rng.uniform(.5, 1.3, drops); g = (np.arange(n) + .5) / n; Y, X = np.meshgrid(g, g, indexing='ij')
    for f in range(frames):
        h = np.zeros((n, n), 'f4')
        for (px, py), a0, a in zip(p, t0, amp):
            age = (f / frames - a0) % 1.0; age *= 1.0
            if age > .42: continue
            r0 = .23 * age * 1.0 / size * 1.6; R0 = r0 + .055; ix = lambda c: np.arange(int((c - R0) * n), int((c + R0) * n) + 1)
            I, J = ix(py), ix(px); dy = (I + .5) / n - py; dx = (J + .5) / n - px; r = np.hypot(dy[:, None], dx[None])
            w = .008 + .012 * age; q = (r - r0) / w; h[np.ix_(I % n, J % n)] += a * (np.exp(-q * q) * np.cos(q * 2.6)) * (1 - age / .42) ** 1.5 * np.minimum(1, age / .02)
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)); s = 1.1
        N = np.stack([-gx * s, gy * s, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True)
        cv2.imwrite(f'{d}/r_{f + 1:04d}.png', np.uint8(np.round((N * .5 + .5) * 255))[..., ::-1])
def paths():
    """Lateral position of each car against s, so the road shader can draw the water their tyres have just cleared."""
    r = np.load(BUILD + '/race.npz'); s = np.linspace(-400, 2200, 4096); im = np.zeros((4, 4096, 3), 'f4')
    for i, c in enumerate('AB'): im[..., i] = (np.interp(s, r[f'{c}_s'], r[f'{c}_d']) + 10) / 20
    cv2.imwrite(T + '/paths.exr', im[..., ::-1]) if os.environ.get('OPENCV_IO_ENABLE_OPENEXR') else np.save(T + '/paths.npy', im)
if __name__ == '__main__':
    boards(); ripples(); paths(); print('textures', len(os.listdir(T)))
