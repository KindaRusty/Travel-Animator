"""Makes assets/ambience/*.ogg, the ambient loops of 8 seconds each, fully synthesized (no samples from anywhere) with
fixed seeds. The other sounds are made by the app itself (web/mix.js).
python tools/ambience.py"""
import os
import subprocess
import sys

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


AMBIENCE = {'waves': waves, 'rain': rain, 'birds': birds, 'wind': wind, 'crickets': crickets,
            'street': street, 'fire': fire}


def level(x, rms=.032, peak=.22):
    """Brings an ambient sound to a common level: below the music, sparse sounds not piercing."""
    return x * min(rms / max(1e-9, np.sqrt((x ** 2).mean())),
                   peak / max(1e-9, np.abs(x).max()))


ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'pylib'))
from imageio_ffmpeg import get_ffmpeg_exe  # noqa: E402

os.makedirs(os.path.join(ROOT, 'assets', 'ambience'), exist_ok=True)
for name, make in AMBIENCE.items():
    pcm = (np.clip(level(make()), -1, 1) * 32767).astype('<i2').tobytes()
    subprocess.run([get_ffmpeg_exe(), '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-',
                    '-c:a', 'libvorbis', '-q:a', '5', '-fflags', '+bitexact',  # The same bytes every time.
                    os.path.join(ROOT, 'assets', 'ambience', name + '.ogg')], input=pcm, check=True)
