"""Shared constants for the rain-race film. Every stage imports this; nothing else defines timing."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, 'build')
OUT = os.path.join(ROOT, 'out')
FPS = 50                    # 1080p50, the native cadence of a European race broadcast
DUR = 30.0
NF = int(FPS * DUR)
W, H = 1920, 1080
SHUTTER = 1 / 100           # seconds: a 180-degree broadcast shutter at 50p
T0, T1 = -8.0, 31.0         # simulated time, with lead-in so the spray is developed at t=0
HZ = 400                    # race-state sample rate
HALF_W = 7.0                # half track width, m
# (cut time, name). The timeline is continuous live action: cuts never skip time.
SHOTS = [(0.0, 'S1'), (4.6, 'S2'), (8.6, 'S3'), (11.5, 'S4'), (16.4, 'S5'), (20.8, 'S6'), (24.6, 'S7'), (27.8, 'S8')]
CARS = {'A': dict(code='LIN', name='LINDQVIST', num=11, team='MERIDIAN', rgb=(0, 179, 164)),
        'B': dict(code='WHI', name='WHITFIELD', num=22, team='ALBION', rgb=(240, 125, 26))}
def shot_at(t):
    s = SHOTS[0]
    for x in SHOTS:
        if t >= x[0] - 1e-9: s = x
    return s[1]
def shot_range(name):
    i = [s[1] for s in SHOTS].index(name)
    return SHOTS[i][0], (SHOTS[i + 1][0] if i + 1 < len(SHOTS) else DUR)
