// Pictures, map files and fonts.
import { fault, FONTS, note, retry } from '/web/shared.js';

/** The page around this one in the version without a server, which holds what an export needs; else null. */
export const outer = (() => {
  try {
    return window.parent.clipFrame ? window.parent : null;
  } catch {
    return null; // Another site: the hidden frame of the Windows app (web/editor/export-frame.js).
  }
})();
/** Drawing errors are also stored in window.PAGE_ERROR so the export server can read the message code. */
export const fail = (key, params) => {
  globalThis.PAGE_ERROR = note(key, params);
  return fault(key, params);
};

/** Fetches a file, retrying momentary network failures. */
export const get = (url, read) =>
  retry(async () => {
    const r = await fetch(url);
    return read ? read(r) : r;
  });

const image = src =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new TypeError(src));
    i.src = src;
  });
// An img element does not say why it failed, so retry it too.
export const loadImg = src =>
  retry(() => image(src)).catch(() => {
    throw fail('e.image', { name: src });
  });

/** Width and height of a JPEG or WebP, read from its header; null when it is something else. */
async function pictureSize(blob) {
  const d = new DataView(await blob.slice(0, 1 << 18).arrayBuffer());
  // "VP8 ": the lossy kind of WebP.
  if (d.byteLength > 30 && d.getUint32(12) === 0x56503820)
    return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
  for (let i = 2; i + 9 < d.byteLength && d.getUint8(i) === 0xff; i += 2 + d.getUint16(i + 2)) {
    const kind = d.getUint8(i + 1);
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind))
      return [d.getUint16(i + 7), d.getUint16(i + 5)];
  }
  return null;
}

/** A map picture, no side longer than `most`. */
export async function mapPicture(src, most) {
  const blob = await get(src, r => r.blob()),
    [w, h] = (await pictureSize(blob)) || [0, 0],
    k = most / Math.max(w, h);
  return createImageBitmap(blob, {
    imageOrientation: 'flipY',
    ...(k < 1
      ? {
          resizeWidth: Math.round(w * k),
          resizeHeight: Math.round(h * k),
          resizeQuality: k < 0.45 ? 'medium' : 'low',
        }
      : {}),
  });
}

const linked = new Set();

/**
 * Loads a font (from node_modules or a user file) and returns a font string falling back to Be Vietnam Pro.
 */
export async function useFont(name, projectId, files = []) {
  const wait = [],
    css = (slug, w) => {
      const href = `/node_modules/@fontsource/${slug}/${w}.css`;
      if (linked.has(href)) return;
      linked.add(href);
      wait.push(
        new Promise(ok => {
          const l = document.createElement('link');
          l.rel = 'stylesheet';
          l.href = href;
          l.onload = l.onerror = ok;
          document.head.append(l);
        }),
      );
    };
  for (const w of [500, 600, 800]) css('be-vietnam-pro', w);
  const f = FONTS.find(f => f.name === name),
    own = files.find(f => f.name === name);
  if (f) for (const w of f.weights) css(f.slug, w);
  if (own && !linked.has(own.file)) {
    linked.add(own.file);
    const face = new FontFace(name, `url("/projects/${projectId}/media/${own.file}")`);
    wait.push(
      face
        .load()
        .then(q => document.fonts.add(q))
        .catch(() => console.warn('Could not read font', name)),
    );
  }
  await Promise.all(wait);
  const fam = JSON.stringify(name),
    text = 'Trip 0123 \u1ebf \u1ee3 \u1eef'; // Latin and Vietnamese letters: both parts of the font
  await Promise.all(
    ['"Be Vietnam Pro"', ...(f || own ? [fam] : [])].flatMap(q =>
      [500, 600, 800].map(w => document.fonts.load(`${w} 40px ${q}`, text)),
    ),
  ).catch(() => {});
  return f || own ? `${fam}, "Be Vietnam Pro"` : '"Be Vietnam Pro"';
}

// Han and kana come from the fonts of the system, in the shapes used in each country.
export const CJK = {
  ja: '"Yu Gothic UI", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP"',
  zh: '"Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", "Noto Sans SC"',
};

/** Whether the graphics chip takes no textures above 4096, as on entry-level phones. */
export function smallChip() {
  const c = new OffscreenCanvas(1, 1).getContext('webgl2'),
    most = c?.getParameter(c.MAX_TEXTURE_SIZE);
  c?.getExtension('WEBGL_lose_context')?.loseContext();
  return most <= 4096;
}

/** Runs at most `n` tasks at a time. */
export function limit(n) {
  let busy = 0;
  const wait = [];
  const next = () => {
    while (busy < n && wait.length) {
      busy++;
      wait
        .shift()()
        .finally(() => {
          busy--;
          next();
        });
    }
  };
  return work =>
    new Promise((ok, no) => {
      wait.push(() => work().then(ok, no));
      next();
    });
}
