# The trailer's score and sound, made here from notes: a television news theme, two beats to the second, for the orchestra
# in the FluidR3 soundfont (MIT licence), played by FluidSynth. Running strings, a brass call, timpani and cymbals where
# the picture cuts, and short swishes on the wipes. No drum beat: the owner wants no beating effects.
#   python3 score.py <out folder>        -> intro.wav (30 s) and rename.wav (4.4 s)
# Needs numpy, scipy, mido, and FluidSynth with /usr/share/sounds/sf2/FluidR3_GM.sf2.
import subprocess, sys, numpy as np
from mido import Message, MidiFile, MidiTrack, MetaMessage
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000
OUT = sys.argv[1]
N = {'C':0,'C#':1,'D':2,'Eb':3,'E':4,'F':5,'F#':6,'G':7,'Ab':8,'A':9,'Bb':10,'B':11}
def n(x): return N[x[:-1]] + 12 * (int(x[-1]) + 1)

def play(notes, name, length):
    """notes: {program: [(start, seconds, pitch, velocity)]}; swells: each program follows its own level curve"""
    m = MidiFile(ticks_per_beat=960); t0 = MidiTrack(); m.tracks.append(t0); t0.append(MetaMessage('set_tempo', tempo=1000000))
    for ch, (prog, (evs, curve, pan)) in enumerate(notes.items()):
        ch = 9 if prog.startswith('128') else ch if ch < 9 else ch + 1
        tr = MidiTrack(); m.tracks.append(tr)
        ev = [(0, Message('program_change', channel=ch, program=48 if prog.startswith('128') else int(prog.split(':')[0]))), (0, Message('control_change', channel=ch, control=10, value=pan)), (0, Message('control_change', channel=ch, control=91, value=24))]
        for k in np.arange(0, length, 0.05): ev.append((k, Message('control_change', channel=ch, control=11, value=int(np.clip(np.interp(k, *zip(*curve)), 0, 127)))))
        for s, d, p, v in evs: ev += [(s, Message('note_on', channel=ch, note=p, velocity=v)), (s + d, Message('note_off', channel=ch, note=p))]
        ev.sort(key=lambda e: e[0]); last = 0
        for at, msg in ev: tk = int(at * 960); tr.append(msg.copy(time=max(0, tk - last))); last = max(last, tk)
    m.save(f'{OUT}/{name}.mid')
    subprocess.run(['fluidsynth', '-ni', '-g', '0.55', '-r', str(SR), '-F', f'{OUT}/{name}-o.wav', '/usr/share/sounds/sf2/FluidR3_GM.sf2', f'{OUT}/{name}.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    a = wavfile.read(f'{OUT}/{name}-o.wav')[1].astype(float) / 32768
    L = int(length * SR); a = a[:L]; return np.vstack([a, np.zeros((L - len(a), 2))])

rng = np.random.default_rng(4)
def T(d): return np.arange(int(d * SR)) / SR
def air(d, peak, lo, hi, amp, pan=(0, 0)):
    """a short swish, for a panel crossing the picture"""
    t = T(d); x = rng.standard_normal(len(t)); out = np.zeros(len(t)); bands = 14
    e = np.where(t < peak, (t / peak) ** 2.6, np.exp(-(t - peak) * 5.5 / max(0.15, d - peak)))
    f = lo * (hi / lo) ** np.clip(np.where(t < peak, t / peak, 1 - 0.6 * (t - peak) / (d - peak)), 0, 1)
    for b in range(bands):
        c = lo * (hi / lo) ** (b / (bands - 1)); y = sosfilt(butter(2, [c * 0.8, min(c * 1.25, SR * 0.47)], 'band', fs=SR, output='sos'), x)
        out += y * np.exp(-(np.log2(f / c) ** 2) * 2.2)
    p = np.linspace(pan[0], pan[1], len(t)); out *= e * amp
    return np.stack([out * np.cos((p + 1) * np.pi / 4), out * np.sin((p + 1) * np.pi / 4)], 1)
def low(d, f0, f1, amp):
    """one soft, deep landing"""
    t = T(d); f = f1 + (f0 - f1) * np.exp(-t * 7); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.4) * np.minimum(1, t / 0.012) * amp
    return np.stack([y, y], 1)
def put(mix, at, x):
    a = int(at * SR); s = max(0, -a); a = max(0, a); m = min(len(x) - s, len(mix) - a)
    if m > 0: mix[a:a + m] += x[s:s + m]
def hall(x, amount, d=1.3):
    t = T(d); ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 5)[:, None]
    ir = sosfilt(butter(1, [180, 5200], 'band', fs=SR, output='sos'), ir, axis=0); ir /= np.sqrt((ir ** 2).sum(0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1); return x + w * amount
def finish(x, name, fade):
    x = sosfilt(butter(2, 28, 'high', fs=SR, output='sos'), x, axis=0)
    x = np.tanh(x / np.abs(x).max() * 1.35); x *= 0.62 / np.abs(x).max()
    k = int(fade * SR); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None] ** 1.4
    wavfile.write(f'{OUT}/{name}.wav', SR, (x * 32767).astype(np.int16))

# ── the news theme ────────────────────────────────────────────────────────────
E16 = 0.125
STRINGS, PLUCK, PIANO, WOOD, CELLI, HORNS, BONES, TRUMPETS, SECTION, LONG, TIMP, KIT = '48:short', '45:plucked', '0:piano', '13:xylophone', '43:bass', '60:horns', '57:trombones', '56:trumpets', '61:brass', '49:held', '47:timpani', '128:cymbals'
def tune(end):
    return {k: [] for k in (STRINGS, PLUCK, PIANO, WOOD, CELLI, HORNS, BONES, TRUMPETS, SECTION, LONG, TIMP, KIT)}
def running(p, s, e, chord, v=84, top=False):
    """the strings' sixteenths, like a wire machine: even, with no beat leaned on"""
    a, b, c = chord; fig = [a, c, b, c, a + 12, c, b, c]
    for i in range(int(round((e - s) / E16))):
        q = fig[i % 8]; t = s + i * E16
        p[STRINGS] += [(t, 0.10, q + 12, v), (t, 0.10, q, v - 8)]; p[PIANO] += [(t, 0.11, q + 12, v - 4), (t, 0.11, q, v - 8)]; p[PLUCK].append((t, 0.12, q + 12, v))
        if top: p[WOOD].append((t, 0.09, q + 12, v - 10))
def held(p, s, e, root, chord, v=70):
    for q in chord: p[LONG].append((s, e - s, q, v))
    p[CELLI] += [(s, e - s - 0.03, root, v + 24), (s, e - s - 0.03, root - 12, v + 12)]
def stab(p, t, d, root, chord, v=112):
    """the whole brass on one chord"""
    for q in chord: p[BONES].append((t, d, q, v)); p[HORNS].append((t, d, q, v - 6)); p[SECTION].append((t, d, q + 12, v - 6))
    p[SECTION].append((t, d, root, v)); p[TRUMPETS].append((t, d, chord[-1] + 12, v - 4))
def call(p, notes, v=108, low=True):
    for t, d, q in notes:
        p[TRUMPETS].append((t, d, n(q), v)); p[SECTION].append((t, d, n(q), v - 10))
        if low: p[HORNS].append((t, d, n(q) - 12, v - 6))
def hit(p, t, root, crash=True, v=116):
    p[TIMP].append((t, 0.9, root, v))
    if crash: p[KIT].append((t, 1.6, 49, v - 14)); p[KIT].append((t, 0.4, 36, v - 30))
def roll(p, s, e, root, v0=30, v1=100):
    k = int((e - s) / 0.055)
    for i in range(k): p[TIMP].append((s + i * 0.055, 0.06, root, int(v0 + (v1 - v0) * (i / k) ** 1.6)))
c3 = lambda x: tuple(n(q) for q in x.split())
flat = lambda v=100: [(0, v), (40, v)]
MIX = {STRINGS: (flat(112), 50), PLUCK: (flat(112), 78), PIANO: (flat(84), 60), WOOD: (flat(70), 88), CELLI: (flat(104), 72), HORNS: (flat(104), 44), BONES: (flat(108), 82), TRUMPETS: (flat(112), 58), SECTION: (flat(104), 68), LONG: (flat(82), 64), TIMP: (flat(118), 64), KIT: (flat(96), 64)}
# each part is played alone and set against the others here, in decibels: the soundfont's own levels leave the quick
# parts, which carry a news theme, far behind the brass
GAIN = {STRINGS: -1, PLUCK: 2, PIANO: 9, WOOD: 15, CELLI: 0, HORNS: -3, BONES: -3, TRUMPETS: 1, SECTION: -2, LONG: -5, TIMP: 4, KIT: 11}
def band(p, name, length):
    return sum(play({k: (v, MIX[k][0], MIX[k][1])}, name, length) * 10 ** (GAIN[k] / 20) for k, v in p.items() if v)

END = 30.0
p = tune(END)
# the logo: a call, and its answer as the letters land
roll(p, 0.0, 0.5, n('D2')); hit(p, 0.5, n('D2')); stab(p, 0.5, 0.42, n('D2'), c3('D3 F#3 A3 D4'), 116)
for t, d, r_, c in [(1.0, 0.2, 'D2', 'D3 F#3 A3 D4'), (1.25, 0.2, 'D2', 'D3 F#3 A3 D4'), (1.5, 1.4, 'G2', 'D3 G3 B3 D4')]: stab(p, t, d, n(r_), c3(c), 106)
call(p, [(0.5, 0.42, 'A4'), (1.0, 0.2, 'A4'), (1.25, 0.2, 'D5'), (1.5, 0.95, 'E5'), (2.5, 0.45, 'D5')], 112)
running(p, 0.5, 3.0, c3('D4 F#4 A4'), 74); hit(p, 1.5, n('G2'), False, 96); roll(p, 2.5, 3.0, n('A2'), 40, 104)
# the scenes: strings running under a line that climbs a step each time
PARTS = [(3, 5, 'D2', 'D4 F4 A4', 'D3 A3 D4 F4'), (5, 6, 'Bb1', 'D4 F4 Bb4', 'D3 Bb3 D4 F4'), (6, 7, 'C2', 'E4 G4 C5', 'E3 C4 E4 G4'),
  (7, 8.5, 'D2', 'D4 F4 A4', 'D3 A3 D4 F4'), (8.5, 10, 'C2', 'E4 G4 C5', 'E3 C4 E4 G4'),
  (10, 12, 'Bb1', 'D4 F4 Bb4', 'F3 Bb3 D4 F4'), (12, 13, 'F2', 'C4 F4 A4', 'F3 A3 C4 F4'), (13, 14, 'C2', 'E4 G4 C5', 'G3 C4 E4 G4'),
  (14, 15.5, 'G2', 'D4 G4 Bb4', 'G3 Bb3 D4 G4'), (15.5, 17, 'A2', 'C#4 E4 A4', 'A3 C#4 E4 A4'),
  (17, 18.5, 'D2', 'D4 F4 A4', 'A3 D4 F4 A4'), (18.5, 20, 'Bb1', 'D4 F4 Bb4', 'Bb3 D4 F4 Bb4'),
  (20, 21.5, 'F2', 'F4 A4 C5', 'A3 C4 F4 A4'), (21.5, 22.5, 'G2', 'G4 Bb4 D5', 'Bb3 D4 G4 Bb4'), (22.5, 23, 'A2', 'E4 A4 C#5', 'A3 C#4 E4 A4'),
  (23, 24, 'Bb1', 'F4 Bb4 D5', 'Bb3 D4 F4 Bb4'), (24, 25, 'C2', 'G4 C5 E5', 'C4 E4 G4 C5'), (25, 26, 'D2', 'A4 D5 F5', 'D4 F4 A4 D5'), (26, 27, 'A2', 'A4 C#5 E5', 'C#4 E4 A4 C#5')]
for s, e, r_, fig, ch in PARTS: running(p, s, e, c3(fig), 84 if s < 17 else 92 if s < 23 else 98, s >= 10); held(p, s, e, n(r_), c3(ch), 60 if s < 14 else 72 if s < 23 else 82)
call(p, [(3.0, .45, 'D5'), (3.5, .2, 'A4'), (3.75, .2, 'D5'), (4.0, .95, 'E5'), (5.0, .7, 'F5'), (5.75, .2, 'E5'), (6.0, .95, 'C5')], 100)
call(p, [(7.0, .45, 'D5'), (7.5, .2, 'A4'), (7.75, .2, 'D5'), (8.0, .45, 'F5'), (8.5, 1.4, 'G5')], 102)
call(p, [(10.0, .95, 'F5'), (11.0, .45, 'D5'), (11.5, .45, 'F5'), (12.0, .95, 'A5'), (13.0, .95, 'G5')], 104)
call(p, [(14.0, .45, 'G4'), (14.5, .2, 'Bb4'), (14.75, .7, 'D5'), (15.5, .95, 'E5'), (16.5, .45, 'C#5')], 98)
call(p, [(17.0, .45, 'D5'), (17.5, .2, 'A4'), (17.75, .2, 'D5'), (18.0, .45, 'F5'), (18.5, .95, 'F5'), (19.5, .45, 'D5')], 106)
call(p, [(20.0, .7, 'A5'), (20.75, .7, 'G5'), (21.5, .95, 'G5'), (22.5, .45, 'E5')], 110)
call(p, [(23.0, .7, 'F5'), (23.75, .2, 'D5'), (24.0, .7, 'G5'), (24.75, .2, 'E5'), (25.0, .7, 'A5'), (25.75, .2, 'F5'), (26.0, .95, 'A5')], 118)
for t, r_, c in [(3, 'D2', 'D3 A3 D4 F4'), (7, 'D2', 'D3 A3 D4 F4'), (10, 'Bb1', 'D3 F3 Bb3 D4'), (14, 'G2', 'D3 G3 Bb3 D4'), (17, 'D2', 'D3 A3 D4 F4'), (20, 'F2', 'F3 A3 C4 F4'), (23, 'Bb1', 'F3 Bb3 D4 F4'), (24, 'C2', 'G3 C4 E4 G4'), (25, 'D2', 'A3 D4 F4 A4'), (26, 'A2', 'A3 C#4 E4 A4')]:
    stab(p, t, 0.34, n(r_), c3(c), 104 if t < 20 else 114); hit(p, t, n(r_) if n(r_) > 33 else n(r_) + 12, True, 104 if t < 20 else 116)
for e, r_ in ((7, 'C2'), (14, 'C3'), (23, 'A2'), (27, 'A2')): roll(p, e - 0.5, e, n(r_), 34, 100)
# the call again, over the lockup, and one last chord
hit(p, 27.0, n('D2')); stab(p, 27.0, 0.42, n('D2'), c3('D3 F#3 A3 D4'), 120)
for t, d in ((27.5, 0.2), (27.75, 0.2)): stab(p, t, d, n('D2'), c3('D3 F#3 A3 D4'), 110)
stab(p, 28.0, 1.3, n('D2'), c3('D3 A3 D4 F#4'), 122); hit(p, 28.0, n('D2'), True, 124); roll(p, 27.55, 28.0, n('A2'), 40, 96)
call(p, [(27.0, .42, 'A4'), (27.5, .2, 'A4'), (27.75, .2, 'D5'), (28.0, 1.3, 'F#5')], 120)
running(p, 27.0, 28.0, c3('D4 F#4 A4'), 92, True); held(p, 28.0, 29.4, n('D2'), c3('A3 D4 F#4 A4 D5'), 92)
x = band(p, 'intro', END)
# the wipes: a full one, and a lighter one for a ribbon
WIPES, LIGHT = (0.5, 3, 7, 14, 23, 27), (10.0, 17.05, 20.0, 24, 25, 26)
def swishes(x, full, light, back=()):
    for i, t in enumerate(full): d = -1 if i % 2 else 1; put(x, t - 0.36, air(0.62, 0.36, 900, 7000, 0.15, (-.9 * d, .9 * d)))
    for t in light: put(x, t - 0.24, air(0.44, 0.24, 1800, 9000, 0.075, (-.9, .9)))
    for t in full: put(x, t, low(0.9, 84, 48, 0.12))
swishes(x, WIPES, LIGHT)
finish(hall(x, .10), 'intro', .35)

# ── the rename: the same theme, set so that its last chord is the one the trailer comes in on ──
D = 4.4
q = tune(D)
hit(q, 0.35, n('D2')); stab(q, 0.35, 0.4, n('D2'), c3('D3 A3 D4 F4'), 108)
running(q, 0.35, 1.35, c3('D4 F4 A4'), 72); running(q, 1.35, 1.85, c3('D4 F4 Bb4'), 78); running(q, 1.85, 2.6, c3('E4 A4 C#5'), 84); running(q, 2.7, 4.4, c3('D4 F#4 A4'), 74)
held(q, 0.35, 1.35, n('D2'), c3('D3 A3 D4 F4'), 56); held(q, 1.35, 1.85, n('Bb1'), c3('D3 Bb3 D4 F4'), 60); held(q, 1.85, 2.65, n('A1'), c3('E3 A3 C#4 E4'), 66)
call(q, [(0.35, .4, 'D5'), (1.35, .4, 'F5'), (1.85, .35, 'E5'), (2.2, .2, 'C#5'), (2.45, .2, 'E5'), (2.7, 1.2, 'F#5')], 104)
roll(q, 2.2, 2.7, n('A2'), 36, 100); hit(q, 2.7, n('D2')); stab(q, 2.7, 1.2, n('D2'), c3('D3 F#3 A3 D4'), 114); held(q, 2.7, 4.4, n('D2'), c3('D3 A3 D4 F#4'), 62)
r = band(q, 'rename', D)
swishes(r, (0.35,), (1.6, 2.7))
finish(hall(r, .10), 'rename', .3)
