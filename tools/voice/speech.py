"""
A sentence to sound, with the place of every piece of it known.

`Mouth.say` takes a line in parts and gives the sound, the sample each part starts and
ends at, and the sounds themselves with their lengths. Everything that makes one person
different from another is here: the mix of voices, the size of the throat, an accent, age.
"""
import hashlib
import os
import re
import unicodedata

import numpy as np
import onnxruntime
from kokoro_onnx.session import embedded_vocab
from kokoro_onnx.tokenizer import Tokenizer
from scipy import signal

import model

RATE = model.RATE
HERE = os.path.dirname(os.path.abspath(__file__))
LAG = 0.06      # Seconds the model's own marks run behind the sound, measured.
VERSION = 8     # Raise it when a change here should make every line again.
# Surnames that are also an everyday word. One is only a name with a capital, and either
# alone or in the middle of a sentence. "He is quick" was once said "Huh is quick".
ALSO_A_WORD = {'he'}


def plain(word: str) -> str:
    w = unicodedata.normalize('NFD', word)
    w = ''.join(c for c in w if not unicodedata.combining(c))
    return w.replace('ø', 'o').replace('Ø', 'O').replace('ł', 'l').replace('’', "'").lower()


def say_as() -> dict:
    out = {}
    with open(os.path.join(HERE, 'say.txt'), encoding='utf8') as f:
        for line in f:
            line = line.rstrip('\n')
            if line and not line.startswith('#'):
                word, sounds = line.split(' ', 1)
                out[word] = sounds
    return out


class Writer:
    """Turns words into sounds, on paper. No model needed."""

    def __init__(self, vocab=None):
        self.tokens = Tokenizer(None, vocab=vocab) if vocab else Tokenizer(None)
        self.words = say_as()
        # Longest first, so "van der Merwe" is found before anything inside it.
        names = sorted(self.words, key=len, reverse=True)
        self.finder = re.compile(
            r"(?<![\w'])(" + '|'.join(re.escape(n).replace(r'\-', r'[\s-]') for n in names) + r")(?='s\b|[^\w']|$|'(?!\w))")
        self.known = {}

    def sounds(self, text: str, accent: str) -> str:
        """The IPA of some words, with the names said the way `say.txt` says them."""
        key = accent + '|' + text
        if key in self.known:
            return self.known[key]
        flat = plain(text)
        out, at = '', 0
        # Same length only when nothing but accents was taken off. That is always so here.
        assert len(flat) == len(text) or text.isascii() is False, text
        src = text if len(flat) == len(text) else flat
        for m in self.finder.finditer(flat):
            if m.group(1) in ALSO_A_WORD and not self._is_name(src, m):
                continue
            out = self._join(out, self._guess(src[at:m.start()], accent))
            out = self._join(out, self.words[re.sub(r'\s', '-', m.group(1))], bool(re.search(r'\w$', src[at:m.start()])))
            at = m.end()
            if flat[at:at + 2] == "'s":
                out += 'z'
                at += 2
        out = self._join(out, self._guess(src[at:], accent), at > 0 and bool(re.match(r'\w', src[at:])))
        self.known[key] = out
        return out

    @staticmethod
    def _is_name(src: str, m: re.Match) -> bool:
        if not src[m.start()].isupper():
            return False
        before = src[:m.start()].rstrip()
        return before[-1:].isalnum() or not re.search(r'\w', src[:m.start()] + src[m.end():])

    @staticmethod
    def _join(a: str, b: str, tight: bool = False) -> str:
        if not a or not b or tight or a.endswith(' ') or b[0] in ' .,!?;:':
            return a + b
        return a + ' ' + b

    def _guess(self, text: str, accent: str) -> str:
        if not re.search(r'\w', text):
            return text
        lead = re.match(r'^\s*[.,!?;:]*\s*', text).group(0)
        tail = re.search(r'\s*$', text).group(0)
        body = text[len(lead):len(text) - len(tail) if tail else None]
        return lead + self.tokens.phonemize(body, accent).strip() + tail

    def write(self, parts: list, spec: dict) -> list:
        """The sounds of each part, ready to be put together."""
        out = []
        swaps = spec.get('sounds') or []
        for i, p in enumerate(parts):
            s = self.sounds(p['text'], spec['accent'])
            for a, b in swaps:
                s = re.sub(a, b, s)
            if i and out and not out[-1].endswith(' ') and not s.startswith(' ') and re.match(r'\w', s) \
                    and (parts[i - 1]['text'].endswith(' ') or p['text'].startswith(' ')):
                s = ' ' + s
            out.append(re.sub(r'\s+', ' ', s))
        return out


class Mouth(Writer):
    def __init__(self, onnx: str, voices: str, threads: int = 2):
        o = onnxruntime.SessionOptions()
        o.intra_op_num_threads = threads
        # Threads that wait by spinning take half of a computer that has other work to do.
        o.add_session_config_entry('session.intra_op.allow_spinning', '0')
        opened = model.open_up(onnx, re.sub(r'\.onnx$', '', onnx) + '-open.onnx')
        self.net = onnxruntime.InferenceSession(opened, o, providers=['CPUExecutionProvider'])
        super().__init__(embedded_vocab(self.net))
        self.voices = np.load(voices)

    def mix(self, spec: dict) -> np.ndarray:
        return sum(self.voices[name] * w for name, w in spec['mix'].items())

    def say(self, written: list, spec: dict, style: dict, seed: str = ''):
        """The sound, and where each part of it is: `[(first, last), ...]` in samples."""
        # A longer throat is the whole sound played slower: lower formants, lower pitch,
        # longer words. The last two are asked back from the model beforehand.
        throat = spec.get('throat', 1.0)
        ids, owner = [], []
        for i, s in enumerate(written):
            t = self.tokens.tokenize(s)
            ids += t
            owner += [i] * len(t)
        if not ids:
            raise ValueError('nothing to say in ' + repr(written))
        book = self.mix(spec)
        style_row = book[min(len(ids), len(book)) - 1]
        audio, steps, _ = self.net.run(None, {
            'tokens': [[0, *ids, 0]],
            'style': style_row.astype(np.float32).reshape(1, 256),
            'speed': np.array([style['speed'] / throat], np.float32),
            'pitch': np.array([style['pitch'] / throat], np.float32),
            'range': np.array([style['range']], np.float32),
        })
        audio = audio.ravel().astype(np.float32)
        ends = np.maximum(np.cumsum(steps.ravel()) * model.FRAME - LAG * RATE, 0)
        if throat != 1.0:
            up, down = 1000, int(round(1000 * throat))
            audio = signal.resample_poly(audio, up, down).astype(np.float32)
            ends = ends / throat
        age = spec.get('age', 0)
        if age:
            audio = self.old(audio, age, seed)
        if spec.get('tilt'):
            audio = tilt(audio, spec['tilt'])
        starts = np.concatenate([[0], ends[:-1]])
        marks = []
        for i in range(len(written)):
            mine = [k + 1 for k, o in enumerate(owner) if o == i]
            marks.append((float(starts[mine[0]]), float(ends[mine[-1]])) if mine else None)
        phones = [(self.symbol(t), float(starts[k + 1]), float(ends[k + 1])) for k, t in enumerate(ids)]
        return audio, marks, phones, owner

    def symbol(self, token: int) -> str:
        if not hasattr(self, 'back'):
            self.back = {v: k for k, v in self.tokens.vocab.items()}
        return self.back[token]

    @staticmethod
    def old(a: np.ndarray, age: float, seed: str) -> np.ndarray:
        """Seventy years of use: the pitch wavers, and some air gets past the voice."""
        rng = np.random.default_rng(int(hashlib.sha1(seed.encode()).hexdigest()[:8], 16))
        n = len(a)
        t = np.arange(n) / RATE
        drift = np.interp(t, np.arange(0, t[-1] + 0.3, 0.12), rng.normal(0, 1, int(t[-1] / 0.12) + 4)[:len(np.arange(0, t[-1] + 0.3, 0.12))])
        wobble = (np.sin(2 * np.pi * 4.7 * t + rng.uniform(0, 6)) * 0.55 + drift * 0.5) * 0.000085 * age * RATE
        a2 = np.interp(np.arange(n) + wobble, np.arange(n), a).astype(np.float32)
        a2 *= 1 + 0.07 * age * np.sin(2 * np.pi * 5.3 * t + rng.uniform(0, 6))
        level = np.sqrt(signal.sosfiltfilt(signal.butter(2, 22, fs=RATE, output='sos'), a2 * a2).clip(0))
        air = signal.sosfilt(signal.butter(2, [1500, 6000], 'bandpass', fs=RATE, output='sos'), rng.normal(0, 1, n))
        return (a2 + air * level * 0.16 * age).astype(np.float32)


def tilt(a: np.ndarray, db: float) -> np.ndarray:
    """Darker (minus) or brighter (plus) above about 2 kHz."""
    split = signal.sosfiltfilt(signal.butter(1, 2000, 'high', fs=RATE, output='sos'), a)
    return (a + split * (10 ** (db / 20) - 1)).astype(np.float32)
