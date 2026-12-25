"""Sound effects, fully synthesized (no samples from anywhere), fixed seeds.
Short sounds return parts (delay, wave, volume, pan); ambient sounds return an 8 second stereo loop.
python sfx.py <name> out.wav  makes one sound to listen to."""
import sys
import wave

import numpy as np

SR = 48000
LOOP = 8 * SR


def hz(m):
    """Frequency of MIDI note m."""
    return 440 * 2 ** ((m - 69) / 12)


def gen(seed):
    """A random generator with a fixed seed."""
    return np.random.default_rng(seed)


def tone(f, d, harm, decay=None, att=.005, rel=.03):
    """A note of `d` seconds built from (harmonic, amplitude) pairs."""
    t = np.arange(int(d * SR)) / SR
    x = sum(
        a * np.sin(2 * np.pi * f * h * t)
        * (np.exp(-t * decay * (1 + .5 * (h - 1))) if decay else 1)
        for h, a in harm if f * h < 16000
    )
    return x * np.minimum(1, t / att) * np.minimum(1, (d - t) / rel)


def sweep(r, d, f0, f1, q=.5):
    """Noise through a moving band-pass (state-variable filter)."""
    n = int(d * SR)
    x = r.standard_normal(n)
    k = np.linspace(0, 1, n)
    f = 2 * np.sin(np.pi * f0 * (f1 / f0) ** np.sin(np.pi * k * .85) / SR)
    lo = bp = 0.
    out = np.empty(n)
    for i in range(n):
        lo += f[i] * bp
        hi = x[i] - lo - q * bp
        bp += f[i] * hi
        out[i] = bp
    return out * np.sin(np.pi * k) ** 1.6


def noise(r, d, cut):
    """Noise with the highs filtered out (moving average), peak amplitude 1."""
    k = max(1, int(SR / cut))
    x = np.convolve(r.standard_normal(int(d * SR) + k), np.ones(k) / k, 'valid')[:int(d * SR)]
    return x / max(1e-9, np.abs(x).max())


def fade(x, a=.25, b=.3):
    """Fades a mono wave in over a and out over b seconds."""
    t = np.arange(len(x)) / SR
    return x * np.minimum(1, t / a) * np.clip((len(x) / SR - t) / b, 0, 1)


# ───────── when a photo appears ─────────
def camera(r):
    """Camera shutter."""
    out = []
    for dt, g in ((0, .34), (.07, .24)):
        n = int(.035 * SR)
        click = np.diff(r.standard_normal(n + 1)) * np.exp(-np.arange(n) / SR * 140)
        out.append((dt, click, g, 0.))
    return out + [(0, sweep(r, .3, 900, 5000), .07, 0.)]


def soft(r=None):
    """Soft pop."""
    t = np.arange(int(.14 * SR)) / SR
    x = (np.sin(2 * np.pi * (330 * t + 1900 * t * t)) * np.exp(-t * 30)
         * np.minimum(1, t / .004))
    return [(0, fade(x, .004, .03), .24, 0.)]


def paper(r=None):
    """Paper flip."""
    r = gen(21)
    n = int(.3 * SR)
    t = np.arange(n) / SR
    flutter = np.interp(t, np.linspace(0, .3, 22), r.uniform(.15, 1, 22))
    x = np.diff(noise(r, .3, 9000), prepend=0) * flutter * np.sin(np.pi * t / .3) ** .8
    return [(0, x / np.abs(x).max(), .17, 0.)]


def ting(r=None):
    """Small high bell."""
    return [(0, tone(hz(96), .8, [(1, 1), (2.76, .2)], decay=7), .11, 0.)]


def wood(r=None):
    """Two knocks on wood."""
    return [
        (dt, tone(f, .13, [(1, 1), (2.4, .45), (3.9, .2)], decay=40, att=.001, rel=.02), g, 0.)
        for dt, f, g in ((0, 820, .2), (.11, 640, .16))
    ]


# ───────── on arrival ─────────
def bell(r=None):
    """Three note bell."""
    return [
        (j * .06, tone(hz(m), 1.1, [(1, 1), (2.76, .25), (5.4, .08)], decay=4.5), .075,
         (-.4, 0, .4)[j])
        for j, m in enumerate((81, 85, 88))
    ]


def ding(r=None):
    """Single ding."""
    return [(0, tone(hz(91), 1.3, [(1, 1), (2, .25), (3, .08)], decay=3.6), .13, 0.)]


def whoosh(r=None):
    """Rising rush of air."""
    x = sweep(gen(31), .55, 400, 4200)
    return [(0, x / np.abs(x).max(), .16, 0.)]


def drum(r=None):
    """Light drum hit."""
    r = gen(32)
    t = np.arange(int(.4 * SR)) / SR
    x = (np.sin(2 * np.pi * (80 * t + 60 * (1 - np.exp(-t * 30)) / 30)) * np.exp(-t * 10)
         + noise(r, .4, 1500) * np.exp(-t * 45) * .35)
    return [(0, fade(x, .002, .08), .28, 0.)]


def sparkle(r=None):
    """Glittering run of notes."""
    r = gen(33)
    return [
        (k * .055 + r.uniform(0, .02), tone(hz(m), .45, [(1, 1), (2.01, .2)], decay=10), .06,
         float(r.uniform(-.7, .7)))
        for k, m in enumerate((93, 97, 100, 102, 105, 100, 109))
    ]


def stamp(r=None):
    """Passport stamp: a dull thud and the tick of rubber on paper."""
    r = gen(41)
    t = np.arange(int(.26 * SR)) / SR
    thud = np.sin(2 * np.pi * (72 * t + 90 * (1 - np.exp(-t * 45)) / 45)) * np.exp(-t * 22)
    slap = noise(r, .26, 3200) * np.exp(-t * 85)
    return [(0, fade(thud + slap * .7, .001, .05), .34, .35)]


# ───────── vehicles and ending ─────────
def engine(r, d, f0, f1, beat, depth, mid=()):
    """Running motor: low tone rich in harmonics, pitch moving from f0 to f1, pulsing at `beat`.
    mid: extra higher harmonics (about 200-800 Hz) so phone speakers still carry it,
    same overall level."""
    t = np.arange(int(d * SR)) / SR
    phase = 2 * np.pi * np.cumsum(f0 + (f1 - f0) * np.sin(np.pi * t / d * .8)) / SR
    pulse = 1 - depth + depth * np.abs(np.sin(np.pi * beat * t))
    x = sum(np.sin(phase * h) / h for h in range(1, 7)) * pulse / 2.2 + noise(r, d, 900) * .25
    if mid:
        y = x + sum(np.sin(phase * h) for h in mid) * pulse * .24
        x = y * np.sqrt(np.mean(x ** 2) / np.mean(y ** 2))
    return fade(x)


def horn(f, d):
    """Ship horn note."""
    return tone(f, d, [(1, 1), (2, .6), (3, .35), (4, .15)], att=.08, rel=.25)


def ride(by, i, t0, t1):
    """Vehicle, ship or footsteps of one leg: [(time, wave, volume, pan)].
    Each leg has its own generator."""
    r, d = gen(1000 + i), t1 - t0 + .15
    t = t0 - .05
    if by == 'car':
        return [(t, engine(r, d, 62, 92, 30, .25, range(4, 10)), .07, 0.)]
    if by == 'bus':
        motor = (t, engine(r, d, 41, 58, 20, .4, range(5, 15)), .1, 0.)
        brake = fade(np.diff(noise(r, .35, 9000), prepend=0), .01, .25)  # Air brake.
        return [motor, (t1 - .15, brake, .12, 0.)]
    if by == 'motorbike':
        return [(t, engine(r, d, 98, 165, 46, .7), .055, 0.)]
    if by == 'ship':
        out = [(t, horn(f, .8), .045, 0.) for f in (98, 147)]
        swell = np.sin(np.pi * 1.3 * np.arange(int(d * SR)) / SR) ** 2  # Waves slapping.
        return out + [(t, fade(noise(r, d, 1400) * (.25 + .75 * swell)), .08, 0.)]
    out = []
    if by == 'walk':
        for k, tt in enumerate(np.arange(t0 + .05, t1 - .05, .3)):
            n = int(.09 * SR)
            step = noise(r, .09, 2200 if k % 2 else 1700) * np.exp(-np.arange(n) / SR * 45)
            out.append((tt, step, .2, .25 if k % 2 else -.25))
    return out


def outro(r, end, S):
    """Ending: a whoosh into a low hit, then chimes while the distance counts up.
    S: pace relative to a 5 s ending."""
    out = [(end - .1, sweep(r, 1.1, 250, 4500), .12, 0.)]
    t = np.arange(int(1.8 * SR)) / SR
    hit = np.sin(2 * np.pi * (38 * t + 5 * (1 - np.exp(-t * 9)))) * np.exp(-t * 2.6)
    out.append((end + .9 * S, hit, .5, 0.))
    return out + [
        (end + 1.3 * S + j * .2 * S, tone(hz(m), 1.6, [(1, 1), (2, .3), (3, .1)], decay=3),
         .075, (j % 2) * .8 - .4)
        for j, m in enumerate((69, 73, 76, 81, 85, 88))
    ]


# ───────── ambient sounds: closed 8 s loops ─────────
# FFT filtering and wrap-around placement leave no seam.
T = np.arange(LOOP) / SR


def band(r, lo, hi, tilt=0.):
    """Looping noise between lo and hi Hz."""
    f = np.fft.rfftfreq(LOOP, 1 / SR)
    f[0] = 1e-3
    h = 1 / np.sqrt(1 + (lo / f) ** 6) / np.sqrt(1 + (f / hi) ** 6) * (f / 1000) ** -tilt
    x = np.fft.irfft(np.fft.rfft(r.standard_normal(LOOP)) * h, LOOP)
    return x / x.std()


def wave_(cycles, phase=0.):
    """A slow sine with a whole number of cycles per loop."""
    return np.sin(2 * np.pi * (cycles * T / 8 + phase))


def put(bus, t, x, gain, pan=0.):
    """Adds x into a stereo loop at second t, wrapping around the end."""
    i = (int(t * SR) + np.arange(len(x))) % LOOP
    np.add.at(bus[:, 0], i, x * gain * np.sqrt((1 - pan) / 2) * 1.414)
    np.add.at(bus[:, 1], i, x * gain * np.sqrt((1 + pan) / 2) * 1.414)


def pair(seed, lo, hi, tilt=0.):
    """Stereo noise band, one seed per channel."""
    return np.stack([band(gen(seed), lo, hi, tilt), band(gen(seed + 1), lo, hi, tilt)], 1)


def waves():
    """Sea waves."""
    swell = (.5 + .5 * wave_(2, -.25)) ** 2.2
    foam = (.5 + .5 * wave_(2, -.4)) ** 4
    return (pair(40, 60, 700, .5) * (.18 + swell)[:, None]
            + pair(42, 1500, 7000) * (foam * .35)[:, None])


def rain():
    """Rain with single drops."""
    r = gen(44)
    x = pair(45, 700, 8000, .3) * .5
    for _ in range(380):
        n = int(.012 * SR)
        put(x, r.uniform(0, 8), r.standard_normal(n) * np.exp(-np.arange(n) / SR * 500),
            r.uniform(.2, 1.3), r.uniform(-.9, .9))
    return x


def birds():
    """Bird chirps over a quiet background."""
    r = gen(48)
    x = pair(49, 300, 2500, .7) * .025
    for t0 in (.3, 1.6, 2.5, 4.1, 4.9, 6.4, 7.5):
        f0, pan, g = r.uniform(2400, 4200), r.uniform(-.8, .8), r.uniform(.35, 1)
        for k in range(int(r.integers(2, 6))):
            d = r.uniform(.05, .11)
            t = np.arange(int(d * SR)) / SR
            f = f0 * (1 + r.uniform(-.25, .35) * t / d + .06 * np.sin(2 * np.pi * 38 * t))
            chirp = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** 2
            put(x, t0 + k * .13, chirp, g, pan)
    return x


def wind():
    """Gusting wind."""
    a = np.clip(.55 + .3 * wave_(1) + .2 * wave_(3, .3), .1, None)
    b = np.clip(.5 + .5 * wave_(2, .6), 0, None) ** 3
    return pair(52, 80, 420, .6) * a[:, None] + pair(54, 450, 900) * (b * .3)[:, None]


def crickets():
    """Night crickets."""
    x = pair(56, 100, 1200, .8) * .02
    voices = ((4600, 14, -.6, 1, 0), (4100, 11, .55, .7, .37), (5200, 9, .1, .35, .71))
    for f, rate, pan, g, ph in voices:
        # Chirp groups, a few pulses each.
        chirp = (np.clip(np.sin(2 * np.pi * (rate / 8 * T + ph)), 0, None) ** .5
                 * np.clip(np.sin(2 * np.pi * 32 * T), 0, None))
        put(x, 0, np.sin(2 * np.pi * f * T) * chirp, g * .5, pan)
    return x


def street():
    """Crowd murmur with two horns."""
    r = gen(60)
    x = pair(61, 50, 300, .5) * .45
    for k in range(7):  # Murmur: several voices, each rising and falling at random.
        env = np.interp(T, np.linspace(0, 8, 41), np.append(e := r.uniform(0, 1, 40) ** 2, e[0]))
        put(x, 0, band(gen(70 + k), 220 + k * 60, 500 + k * 150) * env, .2, (k - 3) / 4)
    for t0, f, pan in ((1.7, 415, .6), (5.8, 330, -.7)):
        for dt in (0, .22):
            put(x, t0 + dt, tone(f, .16, [(1, 1), (2, .5), (3, .3)], att=.01, rel=.05), .35, pan)
    return x


def fire():
    """Campfire crackle."""
    r = gen(80)
    x = pair(81, 60, 500, .7) * (.45 + .1 * wave_(5) + .08 * wave_(11))[:, None]
    for _ in range(130):
        n = int(r.uniform(.003, .018) * SR)
        put(x, r.uniform(0, 8), np.diff(r.standard_normal(n + 1)) * np.exp(-np.arange(n) / (n / 4)),
            r.uniform(.2, 1) ** 2 * 1.3, r.uniform(-.5, .5))
    return x


POP = {'camera': camera, 'soft': soft, 'paper': paper, 'ting': ting, 'wood': wood}
ARRIVE = {'bell': bell, 'ding': ding, 'whoosh': whoosh, 'drum': drum, 'sparkle': sparkle}
AMBIENCE = {'waves': waves, 'rain': rain, 'birds': birds, 'wind': wind, 'crickets': crickets,
            'street': street, 'fire': fire}


def level(x, rms=.032, peak=.22):
    """Brings an ambient sound to a common level: below the music, sparse sounds not piercing."""
    return x * min(rms / max(1e-9, np.sqrt((x ** 2).mean())),
                   peak / max(1e-9, np.abs(x).max()))


def ambience(name):
    """One ambient loop at the common level."""
    return level(AMBIENCE[name]())


def tile(x, n):
    """Repeats a stereo loop to n samples."""
    return np.resize(x, (n, 2))


def preview(name):
    """Preview of one sound, at the level used in the video."""
    if name in AMBIENCE:
        return fade_st(tile(ambience(name), 6 * SR), .4, .6)
    if name in POP or name in ARRIVE:
        parts = (POP.get(name) or ARRIVE[name])(gen(7))
    elif name == 'stamp':
        parts = stamp()
    elif name == 'vehicles':
        parts = (ride('car', 0, .1, 1.5) + ride('motorbike', 1, 1.8, 3.2)
                 + ride('ship', 2, 3.5, 4.9))
    elif name == 'outro':
        parts = outro(gen(7), .15, 1.)
    else:
        raise SystemExit('No such sound')
    n = int((max(t + len(x) / SR for t, x, g, p in parts) + .1) * SR)
    out = np.zeros((n, 2))
    for t, x, g, p in parts:
        i = int(round(t * SR))
        x = x[:n - i]
        out[i:i + len(x), 0] += x * g * np.sqrt((1 - p) / 2) * 1.414
        out[i:i + len(x), 1] += x * g * np.sqrt((1 + p) / 2) * 1.414
    return out


def fade_st(x, a, b):
    """Fades a stereo wave in over a and out over b seconds."""
    t = np.arange(len(x)) / SR
    return x * (np.minimum(1, t / a) * np.clip((len(x) / SR - t) / b, 0, 1))[:, None]


def save(path, x):
    """Writes a stereo wave as 16 bit WAV."""
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    save(sys.argv[2], np.tanh(preview(sys.argv[1]) * 1.25))
