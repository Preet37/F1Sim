"""Engine voice built the way the real sound is made: one pressure pulse per cylinder firing, uneven like the real crank, through resonant pipes.
V6 = 2014-on 1.6 turbo hybrid (90-degree vee on three crank pins, so the gaps alternate 90/150 degrees: that is the rasp). V10 = the early-2000s scream."""
import numpy as np
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
from scipy.ndimage import gaussian_filter1d
SR = 48000
# constants fitted by search until octave balance, tone-to-noise and crest matched recordings of real cars (V6: 1988 McLaren-Honda turbo; V10: 2009 Ferrari V8, nearest available)
CFG = dict(V6=dict(fire=np.array([0, 90, 240, 330, 480, 570]) / 720, top=11900., uneven=0.108, tau=0.000230, res=((286, 3.0, 0.403), (649, 3.0, 0.948), (1131, 3.5, 0.803), (1787, 4.0, 0.172), (3059, 4.0, 0.109)), roll=5971., turbo=1., drive=0.492, aj=0.120, tj=0.0121, gas=1.031, mix=0.565),
           V10=dict(fire=np.arange(10) / 10., top=18300., uneven=0.495, tau=0.000147, res=((705, 3.0, 0.412), (1526, 3.0, 0.400), (2491, 3.5, 0.474), (3723, 4.0, 0.455), (5924, 4.0, 0.076)), roll=13533., turbo=0., drive=0.855, aj=0.247, tj=0.0060, gas=0.342, mix=0.953))
def flt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def peak(x, f, q): w = 2 * np.pi * f / SR; a = np.sin(w) / (2 * q); return lfilter([a, 0, -a], [1 + a, -2 * np.cos(w), 1 - a], x)
def voice(rpm, load, up=(), down=(), kind='V6', seed=1):
    """rpm, load per sample; up/down = sample index of each shift. Returns exhaust (outside) and mechanical (cockpit) signals, unit rms at full load."""
    c = CFG[kind]; g = np.random.default_rng(seed); n = len(rpm); t = np.arange(n) / SR; wob = gaussian_filter1d(g.standard_normal(n), .012 * SR); rpm = rpm * (1 + .0035 * wob / wob.std())
    load = load.copy(); kick = np.zeros(n)
    for i in up: load[i:i + int(.030 * SR)] *= .06; j = i + int(.030 * SR); m = min(n - j, int(.12 * SR)); kick[j:j + m] += np.exp(-np.arange(max(m, 0)) / (.030 * SR))
    for i in down: m = min(n - i, int(.11 * SR)); load[i:i + m] = np.maximum(load[i:i + m], .85 * np.sin(np.pi * np.arange(m) / m))
    load = gaussian_filter1d(load, .0018 * SR); cyc = np.cumsum(rpm / 120.) / SR; on, off = np.zeros(n + 2), np.zeros(n + 2)
    for j, ph in enumerate(c['fire']):
        k = np.arange(np.ceil(cyc[0] - ph), np.floor(cyc[-1] - ph) + 1) + ph; s = np.interp(k, cyc, t) * SR; s = np.clip(s + g.standard_normal(len(s)) * c['tj'] * SR * 120 / np.interp(s, np.arange(n), rpm) / len(c['fire']), 0, n - 1); i = s.astype(int); f = s - i; L = np.interp(s, np.arange(n), load)
        a = (1 + c['uneven'] * np.sin(j * 2.4 + 1)) * np.maximum(1 + c['aj'] * g.standard_normal(len(s)), .1) * (1 + (.10 if j % 2 else -.10)); lean = (g.random(len(s)) < .05 * (1 - L)) * g.uniform(1, 3.5, len(s))      # unburnt charge cracking in the pipe off the throttle
        for b, w in ((on, a * L), (off, a * (.12 + .12 * (1 - L)) + lean * .5)): np.add.at(b, i, w * (1 - f)); np.add.at(b, i + 1, w * f)
    u = np.arange(int(.006 * SR)) / SR; tau = c['tau']; blow = (u / tau) * np.exp(1 - u / tau) - .55 * (u / (2.6 * tau)) * np.exp(1 - u / (2.6 * tau)); soft = (u / (2.4 * tau)) * np.exp(1 - u / (2.4 * tau)) - .6 * (u / (5 * tau)) * np.exp(1 - u / (5 * tau))
    p = fftconvolve(on[:n], blow)[:n] + fftconvolve(off[:n], soft)[:n]; env = np.sqrt(np.maximum(gaussian_filter1d(p ** 2, .00022 * SR), 0)); p += c['gas'] * env * flt(g.standard_normal(n), 'bandpass', [500, 9500])      # gas noise rides on every pulse
    x = c['mix'] * p + sum(k * peak(p, f, q) * 1.6 for f, q, k in c['res']); x /= np.sqrt(np.mean(x[load > .8] ** 2)) if (load > .8).any() else x.std(); x *= 1 + .55 * kick; x = np.tanh(c['drive'] * (x + .12 * x * x)) / c['drive']; x = flt(flt(x, 'low', c['roll'], 1), 'high', 70)
    k5 = np.clip(kick, 0, 1); x += .5 * k5 * flt(g.standard_normal(n), 'bandpass', [140, 1400]); boost = flt(load, 'low', 2.5, 1); mech = .020 * np.sin(2 * np.pi * np.cumsum(rpm / 60 * 10.2) / SR) * (1 + .4 * wob / wob.std()) + .012 * np.sin(2 * np.pi * np.cumsum(rpm / 60 * 17.7) / SR); mech += c['turbo'] * (.016 * np.sin(2 * np.pi * np.cumsum(1250 + 850 * boost) / SR) + .030 * boost * flt(g.standard_normal(n), 'bandpass', [3200, 7000]))
    s = np.sqrt(np.mean(x[load > .8] ** 2)) if (load > .8).any() else x.std(); return x / s, mech * 1.6
