"""
Records every line the game says, and packs them for the browser.

  python record.py --model model.onnx --voices voices.bin             everything that changed
  python record.py ... --only radio,booth                             some packs
  python record.py ... --list mine.json --pack test                   a list of your own
  python record.py ... --share 0/2                                    half the work, for two at once
  python record.py --pack-only                                        only write the packs

A line is made again only when its words, its voice, its delivery or the way they are said
changed. Finished ones are kept in `.cache/`, and when that is empty (a fresh clone) they
are taken out of the packs that are in the repo. See README.md.
"""
import argparse
import glob
import hashlib
import json
import os
import re
import struct
import subprocess
import sys
import time

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'public/assets/voice')
CACHE = os.path.join(HERE, '.cache')
LEDGER = os.path.join(HERE, 'recorded.json')
RATE = 24000
MAGIC = b'F1VX'
# How a line is made small, which changes nothing about how it is said.
SIZE = ('kbps', 'frame')
LOUDNESS = -20.0     # dB below full scale, of the parts where somebody is talking
PEAK = 0.89
ACT = 1              # Raise it when a change in act/ should make every acted line again.
with open(os.path.join(HERE, 'act/again.json')) as f:
    AGAIN = json.load(f)

# Which shape the mouth makes for each sound. See `Mouth` in src/story/contracts.ts.
SHAPES = {
    'm': 'mbp', 'f': 'fv', 'o': 'ɑaæʌɐ', 'u': 'wuʊʍ', 'c': 'ɔɒoɜʃʒʧʤɹɝ', 'e': 'iɪeɛjyI', 's': 'tdszθðnlŋkɡhxçɾʔəɚᵊ',
}
SHAPE_OF = {c: k for k, cs in SHAPES.items() for c in cs}


def digest(*bits) -> str:
    return hashlib.sha1(json.dumps(bits, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


# --- Sound -----------------------------------------------------------------------

def frames(a: np.ndarray, n: int = 120) -> np.ndarray:
    k = len(a) // n
    return np.sqrt((a[:k * n].reshape(k, n) ** 2).mean(1) + 1e-12) if k else np.array([1e-6])


def loudness(a: np.ndarray) -> float:
    """Level of the talking, weighted roughly the way an ear does, in dB."""
    hp = signal.butter(2, 90, 'high', fs=RATE, output='sos')
    hi = signal.butter(1, 1500, 'high', fs=RATE, output='sos')
    x = signal.sosfilt(hp, a)
    x = x + signal.sosfilt(hi, x) * 0.58
    f = frames(x, 480)
    on = f[f > f.max() * 0.06]
    return 20 * np.log10(np.sqrt((on ** 2).mean()))


def level(a: np.ndarray, gain: float) -> np.ndarray:
    x = a * 10 ** ((LOUDNESS + gain - loudness(a)) / 20)
    # The odd sharp consonant is rounded off, so that the rest does not have to be quieter.
    knee = PEAK * 0.72
    over = np.abs(x) > knee
    x[over] = np.sign(x[over]) * (knee + (PEAK - knee) * np.tanh((np.abs(x[over]) - knee) / (PEAK - knee)))
    return x.astype(np.float32)


def quietest(a: np.ndarray, before: float, after: float) -> int:
    """Where to cut between two words: the softest few milliseconds.

    `before` is where the last sound of the first one ends and `after` where the next word
    starts. A T or a B has a silence in front of it that belongs to nobody.
    """
    lo = max(0, int(min(before, after - 0.055 * RATE) - 0.012 * RATE))
    hi = min(len(a), int(after + 0.016 * RATE))
    want = after - 0.015 * RATE
    f = frames(a[lo:hi], 60)
    if len(f) < 3:
        return int(np.clip(after, 0, len(a)))
    s = np.convolve(np.pad(f, 1, 'edge'), np.ones(3) / 3, 'valid')
    # Nearer is better when two places are as quiet as each other.
    far = np.abs(np.arange(len(s)) * 60 + lo + 30 - want) / (hi - lo)
    return lo + int(np.argmin(s * (1 + far * 0.6))) * 60 + 30


def join(phones: list, owner: list, i: int) -> tuple:
    """The end of the last sound before part `i`, and the start of the first one in it."""
    before = [ph for ph, o in zip(phones, owner) if o < i and ph[0] not in ' ˈˌ']
    after = [ph for ph, o in zip(phones, owner) if o >= i and ph[0] != ' ']
    return before[-1][2], after[0][1]


def trimmed(a: np.ndarray, lo: int, hi: int, hush_in: bool, hush_out: bool) -> tuple:
    """Takes silence off the ends. An F or a TH is very soft and is not silence."""
    f = frames(a[lo:hi], 60)
    top = f.max()
    on_in = np.nonzero(f > max(top * (0.003 if hush_in else 0.012), 0.0004))[0]
    on_out = np.nonzero(f > max(top * (0.006 if hush_out else 0.012), 0.0004))[0]
    if len(on_in) == 0 or len(on_out) == 0:
        return lo, hi
    first = lo + int(on_in[0] * 60 - (0.012 if hush_in else 0.03) * RATE)
    last = lo + int((on_out[-1] + 1) * 60 + (0.045 if hush_out else 0.03) * RATE)
    return max(lo, first), min(hi, last)


def faded(a: np.ndarray, fade_in: float, fade_out: float) -> np.ndarray:
    a = a.copy()
    i, o = min(len(a) // 2, int(fade_in * RATE)), min(len(a) // 2, int(fade_out * RATE))
    if i:
        a[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2
    if o:
        a[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return a


# --- Files -----------------------------------------------------------------------

def encode(a: np.ndarray, spec: dict) -> tuple:
    """Opus in an Ogg file, and where the first loud sample is in it against where it is in the sound.

    Not every browser takes the same silence off the front. None of them changes the sound
    itself, so the game finds the first loud sample and works back. Against an mp3 half as big
    again this is much the clearer one: PESQ of 3.8 at 12 kbit/s, where the mp3 had 2.3 at 17.
    """
    import io
    import soundfile
    x = np.clip(a, -0.99, 0.99)
    pcm = (np.concatenate([x, np.zeros(RATE // 100)]) * 32767).astype('<i2')
    # The longest frames there are: nobody is waiting for the other end of a telephone.
    data = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1',
                           '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libopus', '-b:a', f"{spec['kbps']}k",
                           '-application', 'voip', '-frame_duration', str(spec['frame']), '-page_duration', '10000000', '-f', 'ogg', '-'],
                          input=pcm.tobytes(), capture_output=True, check=True).stdout
    back, got = soundfile.read(io.BytesIO(data), dtype='float32')
    whole = signal.resample_poly(x, got // 1000, RATE // 1000).astype(np.float32)
    n = min(len(back), len(whole) + got // 5)
    lag = int(np.argmax(signal.fftconvolve(back[:n], whole[::-1], 'full'))) - (len(whole) - 1)
    first = int(np.argmax(np.abs(back) >= np.abs(back).max() * 0.05))
    return data, round((first - lag) * 1000 / got, 1)


def words_of(text: str, phones: list, t0: float, t1: float) -> list:
    """Hundredths of a second at which each word after the first one starts."""
    words = re.findall(r"\S*\w\S*", text)
    if len(words) < 2:
        return []
    starts, fresh = [], True
    for sym, a, _ in phones:
        if sym in ' .,!?;:—…"“”()':
            fresh = True
        elif fresh:
            starts.append(a)
            fresh = False
    if len(starts) == len(words):
        at = starts
    else:
        # A number or "of the" is one word here and two there. Go by the letters.
        size = np.cumsum([0] + [len(w) + 1 for w in words[:-1]]) / (sum(len(w) + 1 for w in words))
        grid = np.linspace(0, 1, len(starts) + 1)
        at = list(np.interp(size, grid, starts + [t1])) if starts else list(t0 + size * (t1 - t0))
    return [max(0, int(round((x - t0) / RATE * 100))) for x in at[1:]]


def mouth_of(phones: list, t0: float, t1: float) -> str:
    """`m2o5e3`: a shape, and how many fortieths of a second it is held."""
    runs, at = [], 0
    for sym, a, b in phones:
        a, b = max(a, t0), min(b, t1)
        if b <= a:
            continue
        shape = 'x' if sym in ' .,!?;:—…"“”()' else SHAPE_OF.get(sym)
        if shape is None:
            shape = runs[-1][0] if runs else 's'
        end = int(round((b - t0) / RATE * 40))
        n = end - at
        if n <= 0:
            continue
        if runs and runs[-1][0] == shape:
            runs[-1][1] += n
        else:
            runs.append([shape, n])
        at = end
    out = ''
    for shape, n in runs:
        while n > 0:
            k = min(n, 35)
            out += shape + '0123456789abcdefghijklmnopqrstuvwxyz'[k]
            n -= k
    return out


# --- Work ------------------------------------------------------------------------

def make(mouth, job: dict, spec: dict, written: list, key: str) -> list:
    style = spec['styles'][job['style']]
    raw, marks, phones, owner = performed(job, spec) if job.get('acted') else said(mouth, written, spec, style)
    audio = level(raw, style.get('gain', 0))
    parts, out = job['parts'], []
    stop = re.compile(r'[.,!?;:]\s*$')
    for i, p in enumerate(parts):
        if not p.get('clip'):
            continue
        first, last = i == 0 or marks[i - 1] is None, i == len(parts) - 1
        # A stop on either side of the join is a breath: cut anywhere in it, and take it off.
        hush_in = first or bool(stop.search(parts[i - 1]['text'])) or bool(re.match(r'\s*[.,!?;:]', p['text']))
        hush_out = last or bool(stop.search(p['text'])) or bool(re.match(r'\s*[.,!?;:]', parts[i + 1]['text']))
        a = 0 if first else quietest(audio, *join(phones, owner, i))
        b = len(audio) if last else quietest(audio, *join(phones, owner, i + 1))
        a, b = trimmed(audio, a, b, hush_in, hush_out)
        if job.get('acted'):    # somebody who acts breathes, and the room is never quite silent
            heard = [ph for ph, o in zip(phones, owner) if o == i and ph[0] not in ' .,!?;:—…"“”()ˈˌː']
            if heard and hush_in and not first:
                a = max(a, min(int(heard[0][1] - 0.07 * RATE), b - 1))
            if heard and hush_out and not last:
                b = min(b, max(int(heard[-1][2] + 0.11 * RATE), a + 1))
        cut = faded(audio[a:b], 0.004, 0.03 if hush_out else 0.004)
        data, pre = encode(cut, spec)
        mine = [ph for ph, o in zip(phones, owner) if o == i]
        meta = {'ms': round(len(cut) / RATE * 1000), 'pre': pre, 'words': words_of(p['text'], mine, a, b)}
        if job.get('mouth'):
            meta['mouth'] = mouth_of(mine, a, b)
        out.append((p['clip'], data, meta))
    return out


def script(job: dict, spec: dict) -> str:
    """The name of one line as one person acts it: the clip it is played after and the words."""
    clip = spec['acted'][job['style']]
    name = digest('act', ACT, clip, [p['text'] for p in job['parts']], job['written'])
    more = [AGAIN['clips'].get(clip, 0), AGAIN['lines'].get(name, 0)]
    return digest(name, more) if any(more) else name


def performed(job: dict, spec: dict) -> tuple:
    """A line that was acted. `act/speak.py` has written it down already, with the time of every sound."""
    with np.load(os.path.join(CACHE, 'acted', script(job, spec) + '.npz')) as f:
        a, phones = f['a'].astype(np.float32) / 32767 * float(f['top']), json.loads(str(f['phones']))
    if spec.get('tilt'):
        import speech
        a = speech.tilt(a, spec['tilt'])
    owner = [i for i, s in enumerate(job['written']) for _ in s]
    assert len(owner) == len(phones), job
    phones = [(c, t0 * RATE, t1 * RATE) for c, t0, t1 in phones]
    marks = []
    for i in range(len(job['written'])):
        mine = [ph for ph, o in zip(phones, owner) if o == i and ph[0] not in ' .,!?;:—…"“”()ˈˌː']
        marks.append((mine[0][1], mine[-1][2]) if mine else None)
    return a, marks, phones, owner


def said(mouth, written: list, spec: dict, style: dict) -> tuple:
    """The voice itself, before it is cut up and made small. Kept, so that only a change to
    the words or to the voice costs the slow part again."""
    import speech
    voice = {k: v for k, v in spec.items() if k not in ('styles', 'acted', *SIZE)}
    key = digest(speech.VERSION, voice, {k: v for k, v in style.items() if k != 'gain'}, written)
    path = os.path.join(CACHE, 'raw', key[:2], key + '.npz')
    if os.path.exists(path):
        with np.load(path) as f:
            return (f['a'].astype(np.float32) / 32767 * float(f['top']), *json.loads(str(f['rest'])))
    a, marks, phones, owner = mouth.say(written, spec, style, key)
    top = float(np.abs(a).max()) or 1.0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    rest = json.dumps([marks, phones, owner], default=float)
    with open(path + f'.{os.getpid()}', 'wb') as f:
        np.savez(f, a=(a / top * 32767).astype('<i2'), top=top, rest=rest)
    os.replace(path + f'.{os.getpid()}', path)
    return (a, *json.loads(rest))


def recipe(job: dict, spec: dict, written: list, version: int) -> str:
    if job.get('acted'):
        size = {k: spec[k] for k in (*SIZE, 'tilt') if k in spec}
        return digest(script(job, spec), size, spec['styles'][job['style']].get('gain', 0), [bool(p.get('clip')) for p in job['parts']],
                      bool(job.get('mouth')))
    voice = {k: v for k, v in spec.items() if k not in ('styles', 'acted')}
    return digest(version, voice, spec['styles'][job['style']], written, [bool(p.get('clip')) for p in job['parts']],
                  bool(job.get('mouth')))


def cached(key: str):
    path = os.path.join(CACHE, key[:2], key)
    if not os.path.exists(path):
        return None
    with open(path, 'rb') as f:
        n, = struct.unpack('<I', f.read(4))
        metas = json.loads(f.read(n))
        return [(m, f.read(m['size'])) for m in metas]


def keep(key: str, made: list) -> None:
    path = os.path.join(CACHE, key[:2], key)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    head = json.dumps([{**m, 'size': len(d)} for _, d, m in made]).encode()
    with open(path + f'.{os.getpid()}', 'wb') as f:
        f.write(struct.pack('<I', len(head)) + head + b''.join(d for _, d, _ in made))
    os.replace(path + f'.{os.getpid()}', path)


def read_pack(path: str) -> dict:
    with open(path, 'rb') as f:
        blob = f.read()
    assert blob[:4] == MAGIC, path
    n, = struct.unpack('<I', blob[4:8])
    head, base = json.loads(blob[8:8 + n]), 8 + n
    out = {}
    for clip, (off, size, ms, pre, *rest) in head['clips'].items():
        meta = {'ms': ms, 'pre': pre, 'words': rest[0] if rest and rest[0] else []}
        if len(rest) > 1:
            meta['mouth'] = rest[1]
        out[clip] = (meta, blob[base + off:base + off + size])
    return out


def write_pack(path: str, clips: dict) -> str:
    table, blobs, at = {}, [], 0
    for clip, (meta, data) in clips.items():
        row = [at, len(data), meta['ms'], meta['pre']]
        if meta['words'] or 'mouth' in meta:
            row.append(meta['words'] or 0)
        if 'mouth' in meta:
            row.append(meta['mouth'])
        table[clip] = row
        blobs.append(data)
        at += len(data)
    head = json.dumps({'v': 1, 'clips': table}, separators=(',', ':'), ensure_ascii=False).encode()
    blob = MAGIC + struct.pack('<I', len(head)) + head + b''.join(blobs)
    with open(path, 'wb') as f:
        f.write(blob)
    return hashlib.sha1(blob).hexdigest()[:8]


def own_list(path: str, pack: str, voices: dict) -> list:
    """`[{id, voice, text, speed?, style?}, ...]`, for a line nobody has written into the game yet."""
    out = []
    with open(path, encoding='utf8') as f:
        rows = json.load(f)
    for r in rows:
        style = r.get('style') or ('plain' if 'plain' in voices[r['voice']]['styles'] else next(iter(voices[r['voice']]['styles'])))
        if r.get('speed'):
            name = f"{style}*{r['speed']}"
            base = voices[r['voice']]['styles'][style]
            voices[r['voice']]['styles'][name] = {**base, 'speed': base['speed'] * r['speed']}
            style = name
        out.append({'pack': r.get('pack', pack), 'voice': r['voice'], 'style': style,
                    'parts': [{'text': r['text'], 'clip': r['id']}], 'mouth': True})
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('--model')
    ap.add_argument('--voices')
    ap.add_argument('--only', help='packs, with commas; a star at the end means any that start so')
    ap.add_argument('--list')
    ap.add_argument('--pack', default='extra')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--share', default='0/1')
    ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--pack-only', action='store_true')
    ap.add_argument('--no-pack', action='store_true')
    ap.add_argument('--script', help='write what is still to be acted to this file, for act/speak.py, and stop')
    ap.add_argument('--loose', help='also write each line as an ogg of its own in this folder, to listen to')
    o = ap.parse_args()

    listed = json.loads(subprocess.run(['npx', 'tsx', os.path.join(HERE, 'lines.ts')], cwd=ROOT, check=True,
                                       capture_output=True).stdout)
    voices, jobs = listed['voices'], listed['jobs']
    for j in jobs:
        for size in ('headset', 'career'):
            if j.get(size):
                voices.setdefault(j['voice'] + '+' + size, {**voices[j['voice']], **listed[size], **voices[j['voice']].get(size, {})})
                j['voice'] += '+' + size
    if o.list:
        jobs = own_list(o.list, o.pack, voices)
    if o.only:
        want = o.only.split(',')
        jobs = [j for j in jobs if any(j['pack'] == w or (w.endswith('*') and j['pack'].startswith(w[:-1])) for w in want)]

    sys.path.insert(0, HERE)
    import speech
    mouth = speech.Mouth(o.model, o.voices, o.threads) if o.model else None
    writer = mouth or speech.Writer()
    todo = []
    for j in jobs:
        spec = voices[j['voice']]
        j['written'] = writer.write(j['parts'], spec)
        j['key'] = recipe(j, spec, j['written'], speech.VERSION)
    if os.path.abspath(o.out) == OUT:
        thaw(jobs, o.out)
    mine, of = map(int, o.share.split('/'))
    done = set()
    for j in jobs:
        if j['key'] in done or os.path.exists(os.path.join(CACHE, j['key'][:2], j['key'])):
            continue
        done.add(j['key'])
        todo.append(j)
    if o.script:
        rows = {}
        for j in todo:
            spec = voices[j['voice']]
            if j.get('acted') and not os.path.exists(os.path.join(CACHE, 'acted', script(j, spec) + '.npz')):
                rows[script(j, spec)] = {'id': script(j, spec), 'clip': spec['acted'][j['style']], 'mood': j['style'], 'pack': j['pack'],
                                         'text': ''.join(p['text'] for p in j['parts']), 'ipa': ''.join(j['written']),
                                         'parts': [bool(p.get('clip')) for p in j['parts']],
                                         'cuts': [sum(map(len, j['written'][:i])) for i in range(1, len(j['parts']))],
                                         'bits': [p['text'] for p in j['parts']]}
        with open(o.script, 'w') as f:
            json.dump(list(rows.values()), f, indent=0, ensure_ascii=False)
        print(f'{len(rows)} lines to act')
        return
    waiting = [j for j in todo if j.get('acted') and not os.path.exists(os.path.join(CACHE, 'acted', script(j, voices[j['voice']]) + '.npz'))]
    if waiting:
        print(f'{len(waiting)} lines have not been acted yet: --script, then act/speak.py')
    todo = [j for j in todo if j not in waiting][mine::of]
    print(f'{len(jobs)} lines, {len(todo)} to record', flush=True)
    if todo and not o.pack_only:
        if not mouth and not all(j.get('acted') for j in todo):
            raise SystemExit('Lines have changed. Give --model and --voices to record them.')
        t0, secs = time.time(), 0.0
        for i, j in enumerate(todo):
            made = make(mouth, j, voices[j['voice']], j['written'], j['key'])
            keep(j['key'], made)
            secs += sum(m['ms'] for _, _, m in made) / 1000
            if i % 50 == 49 or i == len(todo) - 1:
                print(f'{i + 1}/{len(todo)}  {secs:.0f} s of speech in {time.time() - t0:.0f} s', flush=True)
    if o.loose:
        loose(jobs, o.loose)
    if not o.no_pack:
        pack(jobs, o.out, whole=not (o.only or o.list))


def thaw(jobs: list, out: str) -> None:
    """A fresh clone has the packs and no cache: put back what has not changed."""
    if not os.path.exists(LEDGER):
        return
    with open(LEDGER) as f:
        ledger = json.load(f)
    packs = {}
    for j in jobs:
        path = os.path.join(CACHE, j['key'][:2], j['key'])
        if os.path.exists(path) or ledger.get(j['pack'], {}).get(j['parts_id'] if 'parts_id' in j else first_clip(j)) != j['key']:
            continue
        if j['pack'] not in packs:
            p = os.path.join(out, j['pack'] + '.bin')
            packs[j['pack']] = read_pack(p) if os.path.exists(p) else {}
        have = packs[j['pack']]
        clips = [p['clip'] for p in j['parts'] if p.get('clip')]
        if all(c in have for c in clips):
            keep(j['key'], [(c, have[c][1], have[c][0]) for c in clips])


def loose(jobs: list, folder: str) -> None:
    os.makedirs(folder, exist_ok=True)
    for j in jobs:
        parts = [p for p in j['parts'] if p.get('clip')]
        for p, (_, data) in zip(parts, cached(j['key']) or []):
            words = re.sub(r'[^a-z0-9]+', '-', p['text'].lower()).strip('-')[:60]
            with open(os.path.join(folder, f"{j['voice']}-{j['style']}-{words}.ogg".replace('*', 'x')), 'wb') as f:
                f.write(data)


def first_clip(j: dict) -> str:
    return next(p['clip'] for p in j['parts'] if p.get('clip'))


def pack(jobs: list, out: str, whole: bool) -> None:
    os.makedirs(out, exist_ok=True)
    ledger = {}
    if os.path.exists(LEDGER):
        with open(LEDGER) as f:
            ledger = json.load(f)
    by = {}
    missing = 0
    for j in jobs:
        got = cached(j['key'])
        if got is None:
            missing += 1
            continue
        clips = [p['clip'] for p in j['parts'] if p.get('clip')]
        for c, (meta, data) in zip(clips, got):
            by.setdefault(j['pack'], {})[c] = (meta, data)
        ledger.setdefault(j['pack'], {})[first_clip(j)] = j['key']
    if whole:
        for old in glob.glob(os.path.join(out, '*.bin')):
            if os.path.basename(old)[:-4] not in by:
                os.remove(old)
        ledger = {p: {c: k for c, k in rows.items() if c in by[p]} for p, rows in ledger.items() if p in by}
    total = 0
    for name in sorted(by):
        write_pack(os.path.join(out, name + '.bin'), by[name])
        size = os.path.getsize(os.path.join(out, name + '.bin'))
        total += size
        print(f'{name:18} {len(by[name]):5} clips {sum(m["ms"] for m, _ in by[name].values()) / 1000:7.0f} s {size / 1024:8.0f} KB')
    # A trial in a folder of its own is nobody's business but its own.
    if os.path.abspath(out) == OUT:
        with open(LEDGER, 'w') as f:
            json.dump({p: dict(sorted(ledger[p].items())) for p in sorted(ledger)}, f, indent=0)
            f.write('\n')
        manifest(out)
    print(f'{total / 1048576:.2f} MB written, {missing} lines missing')


def manifest(out: str) -> None:
    """What the game is told: which packs there are, and which version of each."""
    rows = []
    for p in sorted(glob.glob(os.path.join(out, '*.bin'))):
        with open(p, 'rb') as f:
            rows.append(f"  '{os.path.basename(p)[:-4]}': '{hashlib.sha1(f.read()).hexdigest()[:8]}',")
    with open(os.path.join(ROOT, 'src/audio/packs.ts'), 'w') as f:
        f.write('/** The voice files there are, and which version of each. Written by `tools/voice/record.py`. */\n'
                'export const PACKS: Readonly<Record<string, string>> = {\n' + '\n'.join(rows) + '\n};\n')


if __name__ == '__main__':
    main()
