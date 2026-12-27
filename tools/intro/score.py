# The trailer's score and sound, made here from notes: an orchestra from the FluidR3 soundfont (MIT licence), played by
# FluidSynth, with drones, air and shimmer drawn directly. No drums and no pulse: it moves by its harmony.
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
        ch = ch if ch < 9 else ch + 1
        tr = MidiTrack(); m.tracks.append(tr)
        ev = [(0, Message('program_change', channel=ch, program=int(prog.split(':')[0]))), (0, Message('control_change', channel=ch, control=10, value=pan)), (0, Message('control_change', channel=ch, control=91, value=70))]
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
    """a breath of filtered air that rises to its peak and falls away, moving across"""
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
def shimmer(d, pitches, amp, up=True):
    out = np.zeros((int(d * SR), 2)); k = len(pitches)
    for i, p in enumerate(pitches):
        at = (i / k) ** (0.8 if up else 1.2) * d * 0.62; t = T(d - at); f = 440 * 2 ** ((p - 69) / 12)
        y = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 9)) * np.exp(-t * 3.4) * np.minimum(1, t / 0.004) * amp
        a = int(at * SR); q = (0.2 + 0.6 * ((i * 7) % 10) / 10) * np.pi / 2; m = min(len(y), len(out) - a)
        out[a:a + m, 0] += y[:m] * np.cos(q); out[a:a + m, 1] += y[:m] * np.sin(q)
    return out
def drone(length, notes, curve):
    t = T(length); y = np.zeros(len(t))
    for s, e, p in notes:
        g = np.clip((t - s) / 0.5, 0, 1) * np.clip((e - t) / 0.5, 0, 1); f = 440 * 2 ** ((p - 69) / 12)
        for h, a in ((1, 1), (2, 0.4), (3, 0.14)): y += np.sin(2 * np.pi * f * h * t + h) * a * np.sin(g * np.pi / 2)
    y *= np.interp(t, *zip(*curve)); return np.stack([y, y], 1)
def put(mix, at, x):
    a = int(at * SR); s = max(0, -a); a = max(0, a); m = min(len(x) - s, len(mix) - a)
    if m > 0: mix[a:a + m] += x[s:s + m]
def hall(x, amount, d=2.8):
    t = T(d); ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 2.5)[:, None]
    ir = sosfilt(butter(1, [180, 5200], 'band', fs=SR, output='sos'), ir, axis=0); ir /= np.sqrt((ir ** 2).sum(0))
    w = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1); return x + w * amount
def finish(x, name, fade):
    x = sosfilt(butter(2, 28, 'high', fs=SR, output='sos'), x, axis=0)
    x = np.tanh(x / np.abs(x).max() * 1.55) ; x *= 0.89 / np.abs(x).max()
    k = int(fade * SR); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None] ** 1.4
    wavfile.write(f'{OUT}/{name}.wav', SR, (x * 32767).astype(np.int16))

# ── the trailer ───────────────────────────────────────────────────────────────
CH = [ # start, bass, chord (low to high)
 (0.0, 'D2', 'D3 A3 D4 E4 A4'), (3.0, 'B1', 'B2 F#3 B3 D4 F#4'), (7.0, 'G1', 'G2 D3 B3 D4 G4'), (10.6, 'F#1', 'A2 D3 A3 D4 F#4'), (12.4, 'A1', 'A2 E3 A3 C#4 E4'),
 (14.2, 'E1', 'E3 G3 B3 D4 G4'), (15.9, 'F#1', 'F#3 A3 C#4 E4 A4'), (17.5, 'G1', 'G3 B3 D4 G4 B4'), (19.0, 'A1', 'A3 C#4 E4 A4 C#5'), (20.4, 'B1', 'B3 D4 F#4 B4 D5'), (21.9, 'G1', 'G3 B3 D4 G4 D5'),
 (23.4, 'Bb1', 'Bb2 F3 Bb3 D4 F4 Bb4'), (25.4, 'C2', 'C3 G3 C4 E4 G4 C5'), (27.4, 'D2', 'D3 A3 D4 F#4 A4 D5')]
END = 30.0
strings, bass, choir, horn, run, lead, brass, bell = [], [], [], [], [], [], [], []
for i, (s, b, c) in enumerate(CH):
    e = CH[i + 1][0] if i + 1 < len(CH) else END - 0.4
    ps = [n(x) for x in c.split()]
    for p in ps: strings.append((s, e - s + 0.12, p, 84))
    bass += [(s, e - s + 0.05, n(b) + 12, 92), (s, e - s + 0.05, n(b), 84)]
    if s >= 14: choir += [(s, e - s + 0.1, p + (0 if p > 58 else 12), 80) for p in ps[-4:]]
    if s >= 20: horn += [(s, e - s + 0.05, p, 88) for p in ps[1:4]]
    if s >= 23: brass += [(s, e - s + 0.05, p, 92) for p in ps[2:]] + [(s, e - s, n(b) + 12, 96)]
    # flowing broken chords, each note held into the next: motion, not a beat
    if 3 <= s < 27:
        up = [p + 12 for p in ps] + [ps[-2] + 24]; seq = up + up[-2:0:-1]; t = s; j = 0
        while t < e - 0.05:
            g = 0.158 + 0.012 * np.sin(j * 1.3); run.append((t, 0.5, seq[j % len(seq)], int(50 + 16 * np.sin(np.pi * (j % len(seq)) / len(seq)) + min(18, s * 0.7)))); t += g; j += 1
for s, d, p, v in [(3.1,1.35,'F#4',84),(4.45,.95,'A4',84),(5.4,1.6,'B4',90),(7.0,1.5,'D5',92),(8.5,.8,'C#5',84),(9.3,1.3,'B4',84),(10.6,1.2,'A4',88),(11.8,.6,'D5',90),(12.4,1.8,'E5',96),
  (14.2,1.0,'G4',80),(15.2,.7,'B4',84),(15.9,1.6,'C#5',90),(17.5,1.0,'D5',94),(18.5,.5,'E5',94),(19.0,1.4,'C#5',96),(20.4,1.5,'F#5',102),(21.9,.75,'E5',98),(22.65,.75,'D5',98),(23.4,1.4,'F5',108),(24.8,.6,'D5',100),(25.4,1.4,'G5',112),(26.8,.6,'E5',104),(27.4,2.2,'F#5',118)]:
    lead.append((s, d + 0.08, n(p), v)); 
    if s >= 17.5: lead.append((s, d + 0.08, n(p) - 12, v - 10))
harp = [(0.32 + 0.052 * i, 1.5, p, 62 + i) for i, p in enumerate([50,57,62,64,66,69,74,76,78,81,86,88,90,93])] + [(27.42 + 0.045 * i, 2, p, 74 + i) for i, p in enumerate([50,57,62,66,69,74,78,81,86,90,93])]
for s in (7.0, 10.6, 14.2, 17.5, 20.4, 23.4): harp += [(s - 0.36 + 0.04 * i, 1.0, p + 12, 52 + 3 * i) for i, p in enumerate(sorted({n(x) + o for t, _, c in CH if t == s for x in c.split() for o in (0, 12)}))]
bell = [(1.5, 2.5, 86, 76), (1.55, 2.5, 93, 60), (28.55, 1.4, 90, 84), (28.6, 1.4, 93, 74), (28.68, 1.3, 98, 66)]
swell = lambda *k: [(a, b) for a, b in k]
x = play({
 '48:strings': (strings, swell((0,0),(1.4,62),(2.4,60),(3.0,96),(6.6,84),(7,104),(13.6,96),(14.2,84),(17.4,96),(20.4,110),(23.3,116),(23.4,122),(27.2,126),(27.4,127),(28.6,118),(29.8,40)), 64),
 '43:bass': (bass, swell((0,0),(1.2,50),(3,96),(14,92),(20,108),(27.4,124),(28.6,110),(29.8,20)), 70),
 '52:choir': (choir, swell((14,0),(15,52),(17.5,74),(20.4,92),(23.4,112),(27.4,124),(28.8,104),(29.8,30)), 58),
 '60:horns': (horn, swell((20,60),(23.4,100),(27.4,116),(29.6,30)), 46),
 '61:brass': (brass, swell((23.3,56),(24.4,86),(25.4,84),(26.4,98),(27.4,112),(28.4,96),(29.7,20)), 80),
 '46:harp': (harp, swell((0,110),(30,110)), 84),
 '0:piano': (run, swell((3,74),(10,86),(20,98),(23.4,104),(27.3,104)), 52),
 '49:lead': (lead, swell((3,100),(7,112),(14.2,96),(17.5,112),(23.4,124),(27.4,127),(28.6,112),(29.7,36)), 40),
 '9:bells': (bell, swell((0,100),(30,100)), 90),
}, 'intro', END)
put(x, 0, drone(END, [(CH[i][0], (CH[i + 1][0] if i + 1 < len(CH) else END) + 0.3, n(CH[i][1])) for i in range(len(CH))], [(0,0),(1.5,.028),(3,.05),(7,.05),(20,.058),(27.4,.08),(29.6,0)]))
# the camera's moves: through the arch, the cuts, the run of countries, the forty elections closing into one
for at, d, pk, lo, hi, a, pan in [(0.1,1.5,1.0,500,6500,.10,(-.7,.5)),(1.9,1.7,1.05,160,5200,.34,(0,0)),(6.55,.95,.45,260,7000,.24,(-.9,.9)),(10.35,1.0,.42,260,5000,.20,(.8,-.8)),(13.75,.95,.45,260,7000,.24,(-.9,.9)),
   (17.3,1.0,.5,300,5200,.17,(.6,-.6)),(18.2,1.2,.82,200,6500,.27,(-.5,.5)),(20.3,2.1,1.1,700,5200,.11,(.9,-.9)),(21.95,1.2,.6,220,3600,.18,(0,0)),(22.95,.95,.45,240,7600,.28,(-.9,.9)),
   (24.2,.6,.27,500,6400,.15,(.9,-.3)),(25.15,.6,.27,500,6400,.15,(.9,-.3)),(26.05,.6,.27,500,6400,.17,(.9,-.3)),(26.3,1.75,1.15,180,6200,.34,(0,0)),(28.6,1.2,.45,2500,9500,.05,(-.7,.7))]: put(x, at, air(d, pk, lo, hi, a, pan))
for at, a in ((2.98,.30),(7.0,.17),(14.2,.17),(19.06,.24),(23.4,.32),(27.45,.42)): put(x, at, low(2.2, 92, 36.7, a))
put(x, 1.35, shimmer(1.5, [86,90,93,98,102,105], .018)); put(x, 18.6, shimmer(1.4, [81,85,88,93,97,100,105,109], .014)); put(x, 28.7, shimmer(1.25, [90,93,98,102,105,110], .018))
finish(hall(x, .30), 'intro', .5)

# ── the rename ────────────────────────────────────────────────────────────────
D = 4.4
r = play({
 '48:strings': ([(0.1, 1.7, p, 70) for p in (43, 50, 58, 62)] + [(1.7, 1.2, p, 80) for p in (45, 52, 57, 61, 64)] + [(2.85, 1.6, p, 84) for p in (50, 57, 62, 64, 69)], swell((0,0),(1,56),(1.7,72),(2.85,96),(3.6,72),(4.4,58)), 64),
 '43:bass': ([(0.1, 1.6, 43, 80), (1.7, 1.2, 45, 84), (2.85, 1.6, 38, 90)], swell((0,0),(1,60),(2.85,90),(4.4,50)), 70),
 '46:harp': ([(1.65 + 0.06 * i, 1.4, p, 60 + i) for i, p in enumerate([57,61,64,69,73,76,81,85,88,93,97,100])], swell((0,110),(4,110)), 84),
 '9:bells': ([(2.86, 1.5, 86, 84), (2.92, 1.5, 93, 70)], swell((0,100),(4,100)), 80),
}, 'rename', D)
put(r, 0, drone(D, [(0, 1.8, 31), (1.6, 2.95, 33), (2.8, 5, 38)], [(0,0),(1,.03),(2.85,.05),(4.4,.03)]))
put(r, 1.2, shimmer(1.9, [105,102,98,109,100,97,93,104,98,95,90,100,93,88], .013, False))
put(r, 1.35, air(1.7, 1.3, 260, 6200, .16, (.7, -.4))); put(r, 2.85, low(1.5, 80, 36.7, .22))
finish(hall(r, .30), 'rename', .45)
