# The unveiling's music: the Ride of the Valkyries theme (Wagner, 1856, public domain), played from notes written here
# by FluidSynth with the FluidR3 soundfont (MIT licence). Ten seconds, cut to unveil.js: the brass come in as the
# letters start to change and the top of the third call lands on the slam.
#   python3 score.py <out.wav>
import subprocess, sys, numpy as np, os, tempfile
from mido import Message, MidiFile, MidiTrack, MetaMessage
from scipy.io import wavfile
SR, LEN, GO, HIT = 48000, 10.0, 2.7, 7.85
B = (HIT - GO) / 10                       # one beat, a third of a bar of 9/8
N = {'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
def n(x): return N[x[:-1]] + 12 * (int(x[-1]) + 1)
parts = {}
def add(part, at, dur, pitch, vel): parts.setdefault(part, []).append((at, dur, n(pitch), vel))

# one call: a dotted skip, a held step and a long top note
def call(part, at, a, b, c, octave=0, vel=108, long=2.0):
    up = lambda p: p[:-1] + str(int(p[-1]) + octave)
    add(part, at, B * .46, up(a), vel - 8)
    add(part, at + B * .5, B * .15, up(b), vel - 14)
    add(part, at + B * .667, B * .31, up(c), vel - 4)
    add(part, at + B, B * .94, up(b), vel)
    add(part, at + 2 * B, B * long * .97, up(c), vel + 8)
for i, (a, b, c) in enumerate([('F#3', 'B3', 'D4'), ('B3', 'D4', 'F#4')]):
    for part, o in (('horn', 0), ('trombone', -1)): call(part, GO + 4 * B * i, a, b, c, o, 100 + 8 * i)
    if i: call('trumpet', GO + 4 * B * i, a, b, c, 1, 96)
# the third climbs to the top on the slam, and stays
for part, o, v in (('horn', 0, 118), ('trombone', -1, 116), ('trumpet', 1, 112)):
    call(part, GO + 8 * B, 'D4', 'F#4', 'B4', o, v, long=(LEN - .25 - HIT) / B)

# the ride under it: strings running up in threes, woodwinds trilling above
third = B / 3
runs = ['B3', 'C#4', 'D4', 'E4', 'F#4', 'G4']
for k in range(int((HIT - .2) / (third / 2))):
    at = .2 + k * third / 2
    add('violins', at, third / 2 * .9, runs[k % 6] if at < GO else ['F#4', 'B4', 'D5'][k % 3], int(52 + 50 * min(1, at / HIT)))
for k in range(int((LEN - .35) / .07)):
    at = .25 + k * .07
    hi = ('F#5', 'G5') if at < HIT else ('B5', 'C#6')
    add('flutes', at, .07, hi[k % 2], 70 if at < GO else 62)
for at, dur, notes in [(.2, GO - .2, ('B1', 'F#2')), (GO, 4 * B, ('B1', 'F#2')), (GO + 4 * B, 4 * B, ('D2', 'A2')), (GO + 8 * B, 2 * B, ('F#2', 'C#3')), (HIT, LEN - .25 - HIT, ('B1', 'F#2', 'B2'))]:
    for p in notes: add('basses', at, dur - .03, p, 96)
for p in ('D#4', 'F#4', 'B4', 'D#5'): add('choir', HIT, LEN - .3 - HIT, p, 104)
# the drums speak only where the picture turns
for k in range(14): add('timpani', GO - .7 + k * .05, .06, 'B2', 40 + 5 * k)
add('timpani', GO, 1, 'B2', 120); add('timpani', HIT, 2, 'B2', 127)
for k in range(20): add('timpani', HIT + .35 + k * .075, .08, 'B2', 92 - 2 * k)
add('cymbal', GO, 2, 'C#3', 96); add('cymbal', HIT, 2.1, 'C#3', 127); add('cymbal', HIT, 2.1, 'A3', 110)

PROG = {'violins': (48, 52, 46), 'basses': (48, 74, 70), 'horn': (60, 40, 127), 'trumpet': (56, 80, 100), 'trombone': (57, 90, 118),
        'flutes': (73, 58, 70), 'timpani': (47, 64, 120), 'choir': (52, 64, 110), 'cymbal': (None, 64, 112)}
m = MidiFile(ticks_per_beat=960); t0 = MidiTrack(); m.tracks.append(t0); t0.append(MetaMessage('set_tempo', tempo=1000000))
chan = iter([0, 1, 2, 3, 4, 5, 6, 7, 8, 10])
for name, evs in parts.items():
    prog, pan, vol = PROG[name]
    ch = 9 if prog is None else next(chan)
    tr = MidiTrack(); m.tracks.append(tr)
    ev = [(0, Message('program_change', channel=ch, program=prog or 48)), (0, Message('control_change', channel=ch, control=10, value=pan)),
          (0, Message('control_change', channel=ch, control=7, value=vol)), (0, Message('control_change', channel=ch, control=91, value=60))]
    for s, d, p, v in evs: ev += [(s, Message('note_on', channel=ch, note=p, velocity=min(127, v))), (s + d, Message('note_off', channel=ch, note=p))]
    ev.sort(key=lambda e: e[0]); last = 0
    for at, msg in ev: tk = int(at * 960); tr.append(msg.copy(time=max(0, tk - last))); last = max(last, tk)
with tempfile.TemporaryDirectory() as d:
    m.save(f'{d}/a.mid')
    subprocess.run(['fluidsynth', '-ni', '-g', '0.45', '-r', str(SR), '-F', f'{d}/a.wav', '/usr/share/sounds/sf2/FluidR3_GM.sf2', f'{d}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    a = wavfile.read(f'{d}/a.wav')[1].astype(float) / 32768
L = int(LEN * SR); a = np.vstack([a[:L], np.zeros((max(0, L - len(a)), 2))])
# the opening holds back, so the brass and the slam are each a step up
t = np.arange(L) / SR
a *= np.interp(t, [0, .3, GO - .1, GO, HIT - .1, HIT, LEN - .7, LEN], [0, .5, .72, .82, .9, 1, .9, 0])[:, None]
a = np.tanh(a / np.abs(a).max() * 1.5) / np.tanh(1.5) * .93
wavfile.write(sys.argv[1], SR, (a * 32767).astype(np.int16))
