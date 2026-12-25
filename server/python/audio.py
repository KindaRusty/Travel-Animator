"""Synthesizes the 120 BPM background music and the effects timed to the events.
python audio.py events.json out.wav <music volume 0-1> <effects volume 0-1>
    builtin|none|<own song, 48 kHz stereo .wav>
With "layers" in the events the file has six channels, music, effects and videos, without the volumes."""
import json
import sys
import wave

import numpy as np

import sfx as fx
from sfx import hz, tone

EVENTS, OUT, MV, SV, SONG = (
    sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
)
ev = json.load(open(EVENTS))
SR, DUR, END = 48000, ev['duration'], ev['end']
N = int(DUR * SR)
rng = np.random.default_rng(7)
music, drums, sfx = (np.zeros((N, 2)) for _ in range(3))


def add(bus, t, x, gain=1., pan=0.):
    """Mixes mono wave x into a stereo bus at second t."""
    i = int(round(t * SR))
    if i >= N or i < 0:
        return
    x = x[:N - i]
    bus[i:i + len(x), 0] += x * gain * np.sqrt((1 - pan) / 2) * 1.414
    bus[i:i + len(x), 1] += x * gain * np.sqrt((1 + pan) / 2) * 1.414


# Background music: A – E – F#m – D, two seconds each
CH = [(45, [57, 61, 64, 68]), (40, [56, 59, 64, 66]), (42, [57, 61, 64, 66]),
      (38, [57, 62, 66, 69])]
bars = int(np.ceil(DUR / 2)) if SONG == 'builtin' else 0
for b in range(bars):
    t = b * 2.
    root, notes = CH[b % 4]
    if t >= DUR - .5:
        break
    for j, m in enumerate(notes):
        for det, pan in ((-.06, -.7), (.05, .7)):
            pad = tone(hz(m + det), 2.25, [(1, 1), (2, .42), (3, .2), (4, .1), (5, .05)],
                       att=.3, rel=.4)
            add(music, t, pad, .042, pan)
    arp = [0, 2, 1, 3, 2, 0, 3, 1]
    for s in range(8):
        for echo, g in ((0, 1), (.375, .35), (.75, .15)):
            pluck = tone(hz(notes[arp[s]] + 12), .5, [(1, 1), (2, .5), (3, .22), (5, .08)],
                         decay=8)
            add(music, t + s * .25 + echo, pluck, .085 * g,
                (.5 if s % 2 else -.5) * (1 if echo == 0 else -1))
    if ev['intro'] <= t + 2 and t < END:
        for s in range(8):
            tt = t + s * .25
            if ev['intro'] <= tt < END:
                add(music, tt, tone(hz(root), .23, [(1, 1), (2, .35), (3, .12)], decay=3), .19)


def kick():
    t = np.arange(int(.32 * SR)) / SR
    return np.sin(2 * np.pi * (46 * t + 9 * (1 - np.exp(-t * 28)) / 2.2)) * np.exp(-t * 11)


def clap():
    n = int(.2 * SR)
    t = np.arange(n) / SR
    x = np.diff(rng.standard_normal(n + 1))
    return x * np.exp(-t * 26)


def hat():
    n = int(.06 * SR)
    t = np.arange(n) / SR
    return np.diff(rng.standard_normal(n + 2), 2) * np.exp(-t * 80)


# Drums on every beat; the music ducks under each kick.
duck = np.ones(N)


def play_tune(u):
    """Music from the note tables in web/tunes.js, in the same steps as web/local/mix.js."""
    pad = [(1, 1), (2, .42), (3, .2), (4, .1), (5, .05)]
    low = [(1, 1), (2, .35), (3, .12)]
    for b in range(int(np.ceil(DUR / u['bar']))):
        t = b * u['bar']
        if t >= DUR - .5:
            break
        root, notes = u['chords'][b % len(u['chords'])]
        for m in notes:
            for det, pan in ((-.06, -.7), (.05, .7)):
                held = tone(hz(m + det), u['bar'] + .25, pad, att=.3, rel=.4)
                add(music, t, held, u['pad'], pan)
        for at, which, up, g, pan in u['notes']:
            x = tone(hz(notes[which] + 12 * up), u['length'], u['harm'], decay=u['ring'])
            for late, k in u['echo']:
                add(music, t + at + late, x, g * k, -pan if late else pan)

        def on(at):
            return ev['intro'] <= t + at < END - .01

        for at, d, g in u['bass']:
            if on(at):
                add(music, t + at, tone(hz(root), d, low, decay=2), g)
        for at in filter(on, u['kick']):
            add(drums, t + at, kick(), .42)
            k = int((t + at) * SR)
            m = min(N - k, int(.3 * SR))
            duck[k:k + m] = np.minimum(duck[k:k + m], np.linspace(u['duck'], 1, m))
        for at in filter(on, u['snare']):
            add(drums, t + at, clap(), .06)
        for at in filter(on, u['hat']):
            add(drums, t + at, hat(), .022, .3)


if ev.get('tune'):
    play_tune(ev['tune'])
beat = np.arange(ev['intro'], END - .01, .5) if bars else []
for i, t in enumerate(beat):
    add(drums, t, kick(), .5)
    k = int(t * SR)
    m = min(N - k, int(.3 * SR))
    duck[k:k + m] = np.minimum(duck[k:k + m], .5 + .5 * np.linspace(0, 1, m))
    if i % 2:
        add(drums, t, clap(), .085)
    add(drums, t + .25, hat(), .03, .3)
music *= duck[:, None]

# Sounds chosen by the user (defaults when absent).
# Camera and ending are generated even when off, to keep the rng call order.
pick = {'pop': 'camera', 'arrive': 'bell', 'vehicles': True, 'outro': True,
        **ev.get('pick', {})}


def play(parts, at=0., gain=1.):
    """Adds the (delay, wave, volume, pan) parts of one effect."""
    for dt, x, g, p in parts:
        add(sfx, at + dt, x, g * gain, p)


for i, L in enumerate(ev['legs']):
    on = 1 if pick['vehicles'] else 0
    if L['by'] == 'train':
        rumble = fx.sweep(rng, L['t1'] - L['t0'] + .15, 180, 1100)
        add(sfx, L['t0'] - .05, rumble, .08 * on, 0)
        for tt in np.arange(L['t0'] + .125, L['t1'] - .1, .25):  # rail clack, two axles
            for dt, g in ((0, .12), (.06, .08)):
                clack = tone(210, .05, [(1, 1), (2.7, .6), (5.1, .3)], decay=70, att=.001,
                             rel=.01)
                add(sfx, tt + dt, clack, g * on)
    elif L['by'] == 'plane':
        add(sfx, L['t0'] - .05, fx.sweep(rng, L['t1'] - L['t0'] + .15, 350, 3200), .09 * on, 0)
    elif on:
        play(fx.ride(L['by'], i, L['t0'], L['t1']))
    if pick['arrive'] != 'none':
        play(fx.ARRIVE[pick['arrive']](), L['t1'])
    if 'stamp' in L:
        play(fx.stamp(), L['stamp'])
    for p in L['pops']:
        shot = fx.camera(rng)
        if pick['pop'] != 'none':
            play(shot if pick['pop'] == 'camera' else fx.POP[pick['pop']](), p)
if ev.get('outro', True):
    # The sounds stretch with the ending screen length to match the picture (5 s: as before).
    S = round(min(max(DUR - END, 3), 7), 3) / 5
    parts = fx.outro(rng, END, S)
    if pick['outro']:
        play(parts)


def read(path):
    with wave.open(path) as w:
        return np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, 2) / 32768


# Ambient sound of each place: from arrival to departure, faded in and out.
amb = None
for L in ev['legs']:
    a = L.get('amb')
    if not a:
        continue
    i = max(0, int(round((L['t1'] - .2) * SR)))
    n = min(N, int(round((L['t2'] + .2) * SR))) - i
    if n <= 0:
        continue
    if a['kind'] == 'file':
        x = read(a['wav'])
        k = min(int(.3 * SR), len(x) // 3)
        if len(x) < n and k:  # A short file is looped, its tail blended into the head.
            u = np.linspace(0, np.pi / 2, k)[:, None]
            x = np.concatenate([x[:k] * np.sin(u) + x[-k:] * np.cos(u), x[k:-k]])
        x = fx.level(x[:n], .032, .3) if len(x) else np.zeros((1, 2))
    else:
        x = fx.ambience(a['kind'])
    if amb is None:
        amb = np.zeros((N, 2))
    amb[i:i + n] += fx.fade_st(fx.tile(x, n), .5, .6) * a.get('vol', 1)

if SONG not in ('builtin', 'none'):  # Own song: repeated when shorter than the video.
    x = read(SONG)
    if len(x):
        music = np.resize(x, (N, 2)) * (.6 / max(.05, np.abs(x).max()))
bed = music + drums
voice, CV, duck = 0, 0, 1
if ev.get('clips'):  # Video sound: 60 ms fades; the music drops to 35% meanwhile.
    voice, CV, low = np.zeros((N, 2)), ev.get('clipVol', 1), np.ones(N)
    tl = np.arange(N) / SR
    for c in ev['clips']:
        x = read(c['wav'])
        i = int(round(c['t'] * SR))
        x = x[:max(0, N - i)]
        if not len(x):
            continue
        edge = np.minimum(np.arange(len(x)), np.arange(len(x))[::-1])
        ramp = np.minimum(1, edge / (.06 * SR))
        voice[i:i + len(x)] += x * ramp[:, None]
        near = np.minimum(tl - c['t'] + .25, c['t'] + len(x) / SR + .25 - tl) / .25
        low = np.minimum(low, 1 - .65 * np.clip(near, 0, 1))
    duck = low[:, None] if CV > 0 else 1  # Under the sound of a video the music and the places grow quiet.
    voice *= .8

def master(mv, sv, cv):
    """Everything together at these volumes, softly clipped."""
    x = bed * mv
    if amb is not None:
        x = x + amb * sv
    return np.tanh((x * duck + sfx * sv + voice * cv) * 1.25)


# The loudest moment at full volume decides the level, so a lower volume is really heard as one.
GAIN = .89 / max(1e-6, np.abs(master(1, 1, 1)).max())
fi, fo = int(.25 * SR), int(1.3 * SR)


def write(x, tail=b''):
    """Fades in and out, writes 16 bit; `tail` goes behind the sound."""
    x[:fi] *= np.linspace(0, 1, fi)[:, None]
    x[-fo:] *= (np.linspace(1, 0, fo) ** 1.5)[:, None]
    with wave.open(OUT, 'wb') as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    if tail:
        with open(OUT, 'ab') as f:
            f.write(tail)


if ev.get('layers'):  # For the preview, which sets the volumes itself: web/editor/mixer.js.
    effects = sfx if amb is None else sfx + amb * duck
    talk = voice if ev.get('clips') else np.zeros((N, 2))
    write(np.hstack([bed * duck, effects, talk]) / 4, np.float32(GAIN).tobytes())
else:
    write(master(MV, SV, CV) * GAIN)
