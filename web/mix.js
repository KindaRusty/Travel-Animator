// Soundtrack and sound effects, all calculated: no samples. Runs in a worker, web/local/mix-worker.js in the browser and
// server/mix-worker.js on Windows. Only the ambient loops come ready made, from assets/ambience (tools/ambience.py).
// Mono waves are Float32Array; stereo is a pair [left, right].
const SR = 48000;
const { PI, sin, exp, min, max, abs, sqrt, floor, round, ceil } = Math;
const TAU = 2 * PI;

/** Random numbers with a fixed seed: uniform and normal. */
function gen(seed) {
  let a = (seed * 2654435761) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  return {
    uniform: (lo = 0, hi = 1) => lo + (hi - lo) * next(),
    normal() {
      if (spare !== null) {
        const s = spare;
        spare = null;
        return s;
      }
      const r = sqrt(-2 * Math.log(1 - next())),
        q = TAU * next();
      spare = r * sin(q);
      return r * Math.cos(q);
    },
  };
}
const wave = (n, f) => {
  const x = new Float32Array(max(0, floor(n)));
  for (let i = 0; i < x.length; i++) x[i] = f(i / SR, i);
  return x;
};
const white = (r, n) => wave(n, () => r.normal());
const diff = x => wave(x.length - 1, (_, i) => x[i + 1] - x[i]);
/** Difference that keeps the length. */
const diff0 = x => wave(x.length, (_, i) => x[i] - (i ? x[i - 1] : 0));
const peak = x => x.reduce((m, v) => max(m, abs(v)), 0);
const scaled = x => {
  const p = max(1e-9, peak(x));
  return x.map(v => v / p);
};
const hz = m => 440 * 2 ** ((m - 69) / 12);
const clip01 = v => min(1, max(0, v));

const tones = new Map();
/** A note of `d` seconds from [harmonic, amplitude] pairs. Repeated notes are computed once. */
function tone(f, d, harm, { decay = 0, att = 0.005, rel = 0.03 } = {}) {
  const key = [f, d, harm, decay, att, rel].join();
  if (!tones.has(key)) {
    const x = new Float32Array(floor(d * SR));
    for (const [h, a] of harm) {
      if (f * h >= 16000) continue;
      const w = (TAU * f * h) / SR,
        k = (decay * (1 + 0.5 * (h - 1))) / SR;
      for (let i = 0; i < x.length; i++) x[i] += a * sin(w * i) * (decay ? exp(-k * i) : 1);
    }
    for (let i = 0; i < x.length; i++) x[i] *= min(1, i / SR / att) * min(1, (d - i / SR) / rel);
    tones.set(key, x);
  }
  return tones.get(key);
}
/** Noise through a moving band-pass (state-variable filter). */
function sweep(r, d, f0, f1, q = 0.5) {
  const n = floor(d * SR);
  let lo = 0,
    bp = 0;
  return wave(n, (_, i) => {
    const k = i / (n - 1),
      f = 2 * sin((PI * f0 * (f1 / f0) ** sin(PI * k * 0.85)) / SR);
    lo += f * bp;
    bp += f * (r.normal() - lo - q * bp);
    return bp * max(0, sin(PI * k)) ** 1.6;
  });
}
/** Noise with the highs filtered out (moving average), peak amplitude 1. */
function noise(r, d, cut) {
  const n = floor(d * SR),
    k = max(1, floor(SR / cut)),
    src = white(r, n + k);
  let sum = 0;
  for (let i = 0; i < k; i++) sum += src[i];
  return scaled(
    wave(n, (_, i) => {
      const v = sum / k;
      sum += src[i + k] - src[i];
      return v;
    }),
  );
}
const fade = (x, a = 0.25, b = 0.3) =>
  wave(x.length, (t, i) => x[i] * min(1, t / a) * clip01((x.length / SR - t) / b));

// ───────── short effects: lists of [delay, wave, volume, pan] ─────────
const click = r => {
  const n = floor(0.035 * SR),
    x = diff(white(r, n + 1));
  return wave(n, (t, i) => x[i] * exp(-t * 140));
};
const POP = {
  camera: r => [
    [0, click(r), 0.34, 0],
    [0.07, click(r), 0.24, 0],
    [0, sweep(r, 0.3, 900, 5000), 0.07, 0],
  ],
  soft: () => [
    [
      0,
      fade(
        wave(0.14 * SR, t => sin(TAU * (330 * t + 1900 * t * t)) * exp(-t * 30) * min(1, t / 0.004)),
        0.004,
        0.03,
      ),
      0.24,
      0,
    ],
  ],
  paper() {
    const r = gen(21),
      knots = Array.from({ length: 22 }, () => r.uniform(0.15, 1)),
      x = diff0(noise(r, 0.3, 9000));
    const y = wave(x.length, (t, i) => {
      const u = min(20.999, (t / 0.3) * 21),
        k = floor(u);
      return x[i] * (knots[k] + (knots[k + 1] - knots[k]) * (u - k)) * max(0, sin((PI * t) / 0.3)) ** 0.8;
    });
    return [[0, scaled(y), 0.17, 0]];
  },
  // prettier-ignore
  ting: () => [[0, tone(hz(96), 0.8, [[1, 1], [2.76, 0.2]], { decay: 7 }), 0.11, 0]],
  // prettier-ignore
  wood: () => [[0, 820, 0.2], [0.11, 640, 0.16]].map(([dt, f, g]) =>
    [dt, tone(f, 0.13, [[1, 1], [2.4, 0.45], [3.9, 0.2]], { decay: 40, att: 0.001, rel: 0.02 }), g, 0]),
};
const ARRIVE = {
  // prettier-ignore
  bell: () => [81, 85, 88].map((m, j) =>
    [j * 0.06, tone(hz(m), 1.1, [[1, 1], [2.76, 0.25], [5.4, 0.08]], { decay: 4.5 }), 0.075, (j - 1) * 0.4]),
  // prettier-ignore
  ding: () => [[0, tone(hz(91), 1.3, [[1, 1], [2, 0.25], [3, 0.08]], { decay: 3.6 }), 0.13, 0]],
  whoosh: () => [[0, scaled(sweep(gen(31), 0.55, 400, 4200)), 0.16, 0]],
  drum() {
    const y = noise(gen(32), 0.4, 1500);
    const x = wave(
      y.length,
      (t, i) =>
        sin(TAU * (80 * t + (60 * (1 - exp(-t * 30))) / 30)) * exp(-t * 10) + y[i] * exp(-t * 45) * 0.35,
    );
    return [[0, fade(x, 0.002, 0.08), 0.28, 0]];
  },
  sparkle() {
    const r = gen(33);
    // prettier-ignore
    return [93, 97, 100, 102, 105, 100, 109].map((m, k) =>
      [k * 0.055 + r.uniform(0, 0.02), tone(hz(m), 0.45, [[1, 1], [2.01, 0.2]], { decay: 10 }), 0.06,
        r.uniform(-0.7, 0.7)]);
  },
};

/** Passport stamp: a dull thud and the tick of rubber on paper. */
function stamp() {
  const y = noise(gen(41), 0.26, 3200);
  const x = wave(
    y.length,
    (t, i) => sin(TAU * (72 * t + (90 * (1 - exp(-t * 45))) / 45)) * exp(-t * 22) + y[i] * exp(-t * 85) * 0.7,
  );
  return [[0, fade(x, 0.001, 0.05), 0.34, 0.35]];
}

// ───────── vehicles and ending ─────────
/** Running motor: pitch from f0 to f1, pulsing at `beat`; `mid` adds harmonics that phones can play. */
function engine(r, d, f0, f1, beat, depth, mid = []) {
  const hiss = noise(r, d, 900);
  let phase = 0,
    sx = 0,
    sy = 0;
  const y = wave(d * SR, (t, i) => {
    phase += (TAU * (f0 + (f1 - f0) * sin(((PI * t) / d) * 0.8))) / SR;
    const pulse = 1 - depth + depth * abs(sin(PI * beat * t));
    let x = 0;
    for (let h = 1; h < 7; h++) x += sin(phase * h) / h;
    x = (x * pulse) / 2.2 + hiss[i] * 0.25;
    sx += x * x;
    for (const h of mid) x += sin(phase * h) * pulse * 0.24;
    sy += x * x;
    return x;
  });
  const k = mid.length ? sqrt(sx / sy) : 1;
  return fade(y.map(v => v * k));
}
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
function ride(by, i, t0, t1) {
  const r = gen(1000 + i),
    d = t1 - t0 + 0.15,
    t = t0 - 0.05;
  if (by === 'car') return [[t, engine(r, d, 62, 92, 30, 0.25, range(4, 10)), 0.07, 0]];
  if (by === 'bus')
    return [
      [t, engine(r, d, 41, 58, 20, 0.4, range(5, 15)), 0.1, 0],
      [t1 - 0.15, fade(diff0(noise(r, 0.35, 9000)), 0.01, 0.25), 0.12, 0],
    ];
  if (by === 'motorbike') return [[t, engine(r, d, 98, 165, 46, 0.7), 0.055, 0]];
  if (by === 'ship') {
    // prettier-ignore
    const horn = f => tone(f, 0.8, [[1, 1], [2, 0.6], [3, 0.35], [4, 0.15]], { att: 0.08, rel: 0.25 });
    const sea = noise(r, d, 1400);
    const swell = wave(sea.length, (s, k) => sea[k] * (0.25 + 0.75 * sin(PI * 1.3 * s) ** 2));
    return [
      [t, horn(98), 0.045, 0],
      [t, horn(147), 0.045, 0],
      [t, fade(swell), 0.08, 0],
    ];
  }
  const out = [];
  if (by === 'walk')
    for (let k = 0, at = t0 + 0.05; at < t1 - 0.05; k++, at = t0 + 0.05 + k * 0.3) {
      const x = noise(r, 0.09, k % 2 ? 2200 : 1700);
      out.push([at, wave(x.length, (s, j) => x[j] * exp(-s * 45)), 0.2, k % 2 ? 0.25 : -0.25]);
    }
  return out;
}
function outro(r, end, S) {
  const hit = wave(1.8 * SR, t => sin(TAU * (38 * t + 5 * (1 - exp(-t * 9)))) * exp(-t * 2.6));
  // prettier-ignore
  return [
    [end - 0.1, sweep(r, 1.1, 250, 4500), 0.12, 0],
    [end + 0.9 * S, hit, 0.5, 0],
    ...[69, 73, 76, 81, 85, 88].map((m, j) =>
      [end + 1.3 * S + j * 0.2 * S, tone(hz(m), 1.6, [[1, 1], [2, 0.3], [3, 0.1]], { decay: 3 }), 0.075,
        (j % 2) * 0.8 - 0.4]),
  ];
}

// ───────── stereo helpers ─────────
const stereo = n => [new Float32Array(n), new Float32Array(n)];
function add(bus, t, x, gain = 1, pan = 0) {
  const i = round(t * SR),
    n = min(x.length, bus[0].length - i);
  if (i < 0 || n <= 0) return;
  const l = gain * sqrt((1 - pan) / 2) * 1.414,
    r = gain * sqrt((1 + pan) / 2) * 1.414;
  for (let k = 0; k < n; k++) {
    bus[0][i + k] += x[k] * l;
    bus[1][i + k] += x[k] * r;
  }
}
const play = (bus, parts, at = 0) => {
  for (const [dt, x, g, p] of parts) add(bus, at + dt, x, g, p);
};
const tile = (x, n) => x.map(c => wave(n, (_, i) => c[i % c.length]));
const fadeStereo = (x, a, b) => x.map(c => fade(c, a, b));
/** Brings a sound to a common level: `rms` on average, never above `top`. */
function level(x, rms, top) {
  let sum = 0;
  for (const c of x) for (const v of c) sum += v * v;
  const k = min(rms / max(1e-9, sqrt(sum / (2 * x[0].length))), top / max(1e-9, peak(x[0]), peak(x[1])));
  return x.map(c => c.map(v => v * k));
}

/**
 * The whole soundtrack. `ev`: timeline; decoded sounds are passed as stereo pairs. With `ev.layers` it is six channels,
 * music, effects and videos, without the volumes, and the level they need: for web/editor/mixer.js.
 */
export function mix(ev, { musicVol: MV, sfxVol: SV, builtin, tune, song }) {
  const DUR = ev.duration,
    END = ev.end,
    N = floor(DUR * SR),
    rng = gen(7);
  const drums = stereo(N),
    sfx = stereo(N);
  let music = stereo(N);

  // Background music: A – E – F#m – D, two seconds each.
  // prettier-ignore
  const CH = [[45, [57, 61, 64, 68]], [40, [56, 59, 64, 66]], [42, [57, 61, 64, 66]], [38, [57, 62, 66, 69]]];
  const arp = [0, 2, 1, 3, 2, 0, 3, 1],
    bars = builtin ? ceil(DUR / 2) : 0;
  // prettier-ignore
  const PAD = [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]], PLUCK = [[1, 1], [2, 0.5], [3, 0.22], [5, 0.08]],
    BASS = [[1, 1], [2, 0.35], [3, 0.12]];
  for (let b = 0; b < bars && b * 2 < DUR - 0.5; b++) {
    const t = b * 2,
      [root, notes] = CH[b % 4];
    for (const m of notes)
      for (const [det, pan] of [
        [-0.06, -0.7],
        [0.05, 0.7],
      ])
        add(music, t, tone(hz(m + det), 2.25, PAD, { att: 0.3, rel: 0.4 }), 0.042, pan);
    for (let s = 0; s < 8; s++) {
      const x = tone(hz(notes[arp[s]] + 12), 0.5, PLUCK, { decay: 8 });
      for (const [echo, g] of [
        [0, 1],
        [0.375, 0.35],
        [0.75, 0.15],
      ])
        add(music, t + s * 0.25 + echo, x, 0.085 * g, (s % 2 ? 0.5 : -0.5) * (echo ? -1 : 1));
      const at = t + s * 0.25;
      if (ev.intro <= at && at < END) add(music, at, tone(hz(root), 0.23, BASS, { decay: 3 }), 0.19);
    }
  }
  // Drums; the music ducks under each kick.
  const duck = new Float32Array(N).fill(1);
  const kick = (t, gain, low) => {
    add(
      drums,
      t,
      wave(0.32 * SR, s => sin(TAU * (46 * s + (9 * (1 - exp(-s * 28))) / 2.2)) * exp(-s * 11)),
      gain,
    );
    const k = floor(t * SR),
      len = floor(0.3 * SR);
    for (let j = 0; j < len && k + j < N; j++) duck[k + j] = min(duck[k + j], low + ((1 - low) * j) / len);
  };
  const clap = (t, gain) => {
    const x = diff(white(rng, 0.2 * SR + 1));
    add(
      drums,
      t,
      wave(x.length, (s, j) => x[j] * exp(-s * 26)),
      gain,
    );
  };
  const hat = (t, gain) => {
    const y = diff(diff(white(rng, 0.06 * SR + 2)));
    add(
      drums,
      t,
      wave(y.length, (s, j) => y[j] * exp(-s * 80)),
      gain,
      0.3,
    );
  };
  if (builtin)
    for (let i = 0, t = ev.intro; t < END - 0.01; i++, t = ev.intro + i * 0.5) {
      kick(t, 0.5, 0.5);
      if (i % 2) clap(t, 0.085);
      hat(t + 0.25, 0.03);
    }
  // The other tunes come as note tables (web/tunes.js).
  for (let b = 0; tune && b * tune.bar < DUR - 0.5; b++) {
    const t = b * tune.bar,
      [root, notes] = tune.chords[b % tune.chords.length],
      on = at => ev.intro <= t + at && t + at < END - 0.01;
    for (const m of notes)
      for (const side of [-1, 1]) {
        const held = tone(hz(m + (side < 0 ? -0.06 : 0.05)), tune.bar + 0.25, PAD, { att: 0.3, rel: 0.4 });
        add(music, t, held, tune.pad, side * 0.7);
      }
    for (const [at, which, up, g, pan] of tune.notes) {
      const x = tone(hz(notes[which] + 12 * up), tune.length, tune.harm, { decay: tune.ring });
      for (const [late, k] of tune.echo) add(music, t + at + late, x, g * k, late ? -pan : pan);
    }
    for (const [at, d, g] of tune.bass)
      if (on(at)) add(music, t + at, tone(hz(root), d, BASS, { decay: 2 }), g);
    for (const at of tune.kick.filter(on)) kick(t + at, 0.42, tune.duck);
    for (const at of tune.snare.filter(on)) clap(t + at, 0.06);
    for (const at of tune.hat.filter(on)) hat(t + at, 0.022);
  }
  if (builtin || tune) for (const c of music) for (let i = 0; i < N; i++) c[i] *= duck[i];

  // Effects chosen by the user.
  const pick = ev.pick;
  ev.legs.forEach((L, i) => {
    if (pick.vehicles) {
      const d = L.t1 - L.t0 + 0.15;
      if (L.by === 'train') {
        add(sfx, L.t0 - 0.05, sweep(rng, d, 180, 1100), 0.08);
        // prettier-ignore
        const clack = tone(210, 0.05, [[1, 1], [2.7, 0.6], [5.1, 0.3]], { decay: 70, att: 0.001, rel: 0.01 });
        for (let t = L.t0 + 0.125; t < L.t1 - 0.1; t += 0.25) {
          add(sfx, t, clack, 0.12);
          add(sfx, t + 0.06, clack, 0.08);
        }
      } else if (L.by === 'plane') add(sfx, L.t0 - 0.05, sweep(rng, d, 350, 3200), 0.09);
      else play(sfx, ride(L.by, i, L.t0, L.t1));
    }
    if (pick.arrive !== 'none') play(sfx, ARRIVE[pick.arrive](), L.t1);
    if (L.stamp !== undefined) play(sfx, stamp(), L.stamp);
    if (pick.pop !== 'none') for (const p of L.pops) play(sfx, POP[pick.pop](rng), p);
  });
  if (ev.outro !== false && pick.outro) play(sfx, outro(rng, END, min(max(DUR - END, 3), 7) / 5));

  // Ambient sound of each place, faded in and out.
  const amb = stereo(N);
  for (const L of ev.legs) {
    if (!L.amb?.pcm) continue;
    const i = max(0, round((L.t1 - 0.2) * SR)),
      n = min(N, round((L.t2 + 0.2) * SR)) - i;
    if (n <= 0) continue;
    let x = L.amb.pcm;
    if (L.amb.kind === 'file') {
      const k = min(floor(0.3 * SR), floor(x[0].length / 3));
      if (x[0].length < n && k)
        // A short file is looped, its tail blended into the head.
        x = x.map(c =>
          wave(c.length - k, (_, j) => {
            if (j >= k) return c[j];
            const u = ((PI / 2) * j) / (k - 1 || 1);
            return c[j] * sin(u) + c[c.length - k + j] * Math.cos(u);
          }),
        );
      x = level(
        x.map(c => c.subarray(0, n)),
        0.032,
        0.3,
      );
    }
    if (!x[0].length) continue;
    fadeStereo(tile(x, n), 0.5, 0.6).forEach((c, s) => {
      for (let j = 0; j < n; j++) amb[s][i + j] += c[j] * (L.amb.vol ?? 1);
    });
  }

  if (song?.[0].length) {
    // Own song: repeated when shorter than the video.
    const g = 0.6 / max(0.05, peak(song[0]), peak(song[1]));
    music = tile(song, N).map(c => c.map(v => v * g));
  }
  // Video sound: 60 ms fades; the music drops to 35% meanwhile.
  const voice = stereo(N),
    low = new Float32Array(N).fill(1),
    CV = ev.clips.length ? ev.clipVol : 0;
  for (const c of ev.clips) {
    const i = round(c.t * SR),
      n = min(c.pcm[0].length, N - i);
    if (n <= 0) continue;
    for (let j = 0; j < n; j++) {
      const ramp = min(1, min(j, n - 1 - j) / (0.06 * SR));
      voice[0][i + j] += c.pcm[0][j] * ramp;
      voice[1][i + j] += c.pcm[1][j] * ramp;
    }
    const pad = round(0.25 * SR);
    for (let j = max(0, i - pad); j < min(N, i + n + pad); j++)
      low[j] = min(low[j], 1 - 0.65 * clip01(min(j - i + pad, i + n + pad - j) / pad));
  }

  // Master: soft clip, one level, fade in and out.
  const under = i => (CV > 0 ? low[i] : 1),
    sum = (s, i, mv, sv, cv) => {
      const bed = ((music[s][i] + drums[s][i]) * mv + amb[s][i] * sv) * under(i);
      return Math.tanh((bed + sfx[s][i] * sv + voice[s][i] * cv * 0.8) * 1.25);
    };
  // The loudest moment at full volume decides the level, so a lower volume is really heard as one.
  let loudest = 1e-6;
  for (const s of [0, 1])
    for (let i = 0; i < N; i++) loudest = max(loudest, abs(Math.fround(sum(s, i, 1, 1, 1))));
  const gain = 0.89 / loudest,
    fi = 0.25 * SR,
    fo = 1.3 * SR,
    // In place: two minutes of layers are 138 MB.
    faded = (channels, g) => {
      for (const c of channels)
        for (let i = 0; i < N; i++) c[i] = c[i] * g * min(1, i / fi) * min(1, (N - 1 - i) / fo) ** 1.5;
      return channels;
    };
  if (!ev.layers)
    return faded(
      [0, 1].map(s => wave(N, (_, i) => sum(s, i, MV, SV, CV))),
      gain,
    );
  const layers = [
    s => i => (music[s][i] + drums[s][i]) * under(i),
    s => i => amb[s][i] * under(i) + sfx[s][i],
    s => i => voice[s][i] * 0.8,
  ].flatMap(layer => [0, 1].map(s => wave(N, (_, i) => layer(s)(i))));
  return [...faded(layers, 1 / 4), Float32Array.of(gain)];
}

/** Preview of one effect, at the level used in the video. `loop`: the ambient loop, if it is one. */
export function preview(name, loop) {
  let out;
  if (loop) out = fadeStereo(tile(loop, 6 * SR), 0.4, 0.6);
  else {
    const make = { ...POP, ...ARRIVE, stamp }[name];
    const parts = make
      ? make(gen(7))
      : name === 'outro'
        ? outro(gen(7), 0.15, 1)
        : [...ride('car', 0, 0.1, 1.5), ...ride('motorbike', 1, 1.8, 3.2), ...ride('ship', 2, 3.5, 4.9)];
    out = stereo(floor((max(...parts.map(([t, x]) => t + x.length / SR)) + 0.1) * SR));
    play(out, parts);
  }
  return out.map(c => c.map(v => Math.tanh(v * 1.25)));
}

/** 16 bit WAV file of some channels, with `tail` behind the sound. */
export function wav(channels, tail = '') {
  const head = new DataView(new ArrayBuffer(44)),
    n = channels.length,
    data = new Int16Array(channels[0].length * n),
    word = (at, s) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  for (const [k, c] of channels.entries())
    for (let i = 0; i < c.length; i++) data[i * n + k] = Math.max(-1, Math.min(1, c[i])) * 32767;
  word(0, 'RIFF');
  head.setUint32(4, 36 + data.byteLength, true);
  word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, n, true);
  head.setUint32(24, SR, true);
  head.setUint32(28, SR * n * 2, true);
  head.setUint16(32, n * 2, true);
  head.setUint16(34, 16, true);
  word(36, 'data');
  head.setUint32(40, data.byteLength, true);
  return new Blob([head, data, tail], { type: 'audio/wav' });
}
