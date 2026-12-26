"""Sets the game's engine voice beside film/src/engine.py's V6 on one identical lap fragment.

    python3 scripts/compareEngineVoice.py OUTDIR

Needs numpy and scipy, and npx on the path. Writes both as WAV files, prints the
octave balance of each and the largest difference between them."""
import json, os, subprocess, sys, wave
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import welch
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'film', 'src'))
import engine as film
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else 'audit-out/engine'); os.makedirs(OUT, exist_ok=True)
SR, BLOCK = film.SR, 128


def lap():
    """Five full-throttle gears, a braking zone down three, a part-throttle corner."""
    rpm, load, up, down = [], [], [], []
    for g in range(5):
        n = int((0.9 + 0.25 * g) * SR); rpm.append(np.linspace(9200, 11800, n)); load.append(np.ones(n)); up.append(sum(map(len, rpm)))
    n = int(.5 * SR); rpm.append(np.full(n, 9400.)); load.append(np.ones(n))
    for g in range(3):
        down.append(sum(map(len, rpm))); n = int(.42 * SR); rpm.append(np.linspace(11000, 8200, n)); load.append(np.zeros(n))
    n = int(1.2 * SR); rpm.append(np.linspace(7600, 8600, n)); load.append(np.full(n, .45))
    r, l = np.concatenate(rpm), np.concatenate(load); n = len(r) // BLOCK * BLOCK
    return gaussian_filter1d(r[:n], .006 * SR), l[:n], up, down


def octaves(x):
    f, p = welch(x, SR, nperseg=8192); out = []
    for c in (63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000):
        m = (f >= c / 2 ** .5) & (f < c * 2 ** .5); out.append(10 * np.log10(p[m].sum() + 1e-12))
    return np.array(out) - 10 * np.log10(p.sum())


def tone_to_noise(x, rpm):
    """How far the firing harmonics stand above what lies between them, dB, at steady revs."""
    f, p = welch(x, SR, nperseg=16384); h = rpm / 60 * 3; lines, gaps = [], []
    for k in range(1, 9): lines.append(p[np.abs(f - k * h) < 14].max()); gaps.append(np.median(p[np.abs(f - (k + .25) * h) < 14]))
    return 10 * np.log10(np.mean(np.array(lines) / np.array(gaps)))


def save(name, x):
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x * .22, -1, 1) * 32767).astype('<i2').tobytes())


def game(rpm, load, up, down):
    t = dict(sr=SR, block=BLOCK, rpm=rpm[::BLOCK].tolist(), load=load[::BLOCK].tolist(), up=up, down=down)
    json.dump(t, open(os.path.join(OUT, 'trace.json'), 'w'))
    print(' ', subprocess.check_output(['npx', 'tsx', 'scripts/renderEngineVoice.ts', OUT + '/trace.json', OUT + '/game.f32'], cwd=ROOT, text=True).strip())
    return np.fromfile(OUT + '/game.f32', '<f4').astype(float)


rpm, load, up, down = lap()
ref, _ = film.voice(rpm.copy(), load.copy(), up, down, 'V6', 3); got = game(rpm, load, up, down)
rms = lambda x: np.sqrt(np.mean(x[load > .8] ** 2))
print('  full-load rms, game', round(rms(got), 3), ' film', round(rms(ref), 3)); got = got / rms(got)
save('engine-film.wav', ref); save('engine-game.wav', got)
a, b = octaves(ref), octaves(got)
print('  octave   film    game    diff   (dB of the whole)')
for c, x, y in zip((63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000), a, b): print(f'  {c:6d} {x:7.1f} {y:7.1f} {y - x:7.1f}')
loud = a > -30
print(f'  worst octave within 30 dB of the total: {np.abs(b - a)[loud].max():.1f} dB')
print(f'  crest factor: film {np.abs(ref).max() / ref.std():.2f}  game {np.abs(got).max() / got.std():.2f}')
n = 3 * SR // BLOCK * BLOCK; r, l = np.full(n, 11000.), np.ones(n)
s1, _ = film.voice(r.copy(), l.copy()); s2 = game(r, l, [], [])
print(f'  tone to noise at 11,000 rpm: film {tone_to_noise(s1, 11000):.1f} dB  game {tone_to_noise(s2, 11000):.1f} dB')
o1, _ = film.voice(r.copy(), np.where(np.arange(n) < SR, 1., 0.)); o2 = game(r, np.where(np.arange(n) < SR, 1., 0.), [], []); tail = slice(2 * SR, n)
print(f'  off the throttle, against on it: film {20 * np.log10(o1[tail].std() / o1[:SR].std()):.1f} dB  game {20 * np.log10(o2[tail].std() / o2[SR // 4:SR].std()):.1f} dB')
