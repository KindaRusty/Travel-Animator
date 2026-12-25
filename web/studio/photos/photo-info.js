// When and where a photo or video was taken, read from the file itself. Nothing is sent anywhere.
const text = (d, at, n) => {
  let s = '';
  for (let i = 0; i < n && at + i < d.byteLength; i++) s += String.fromCharCode(d.getUint8(at + i));
  return s;
};
/** Milliseconds of a wall clock time, read as if it were UTC: photos are only compared with each other. */
const clock = (y, mo, d, h = 0, mi = 0, s = 0) => {
  const t = Date.UTC(y, mo - 1, d, h, mi, s);
  const sound =
    y >= 1990 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && h < 24 && mi < 60 && s < 61;
  return sound && Number.isFinite(t) ? t : null;
};
const spot = (lat, lon) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && (lat || lon)
    ? { lat, lon }
    : {};

/** Reads an Exif block starting at its byte order mark ("II" or "MM"). */
export function readExif(d, base = 0) {
  const little = text(d, base, 2) === 'II';
  if (!little && text(d, base, 2) !== 'MM') return {};
  const u16 = at => d.getUint16(base + at, little),
    u32 = at => d.getUint32(base + at, little);
  /** Entries of one directory: tag -> { count, at } with the place of the value. */
  const folder = at => {
    const found = new Map();
    if (!at || base + at + 2 > d.byteLength) return found;
    const n = u16(at);
    for (let i = 0; i < n; i++) {
      const e = at + 2 + i * 12;
      if (base + e + 12 > d.byteLength) break;
      const bytes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][u16(e + 2)] || 1,
        count = u32(e + 4);
      found.set(u16(e), { count, at: bytes * count > 4 ? u32(e + 8) : e + 8 });
    }
    return found;
  };
  const degrees = e => {
    const part = i => u32(e.at + i * 8) / (u32(e.at + i * 8 + 4) || 1);
    return part(0) + part(1) / 60 + part(2) / 3600;
  };
  try {
    const main = folder(u32(4)),
      exif = main.has(0x8769) ? folder(u32(main.get(0x8769).at)) : new Map(),
      gps = main.has(0x8825) ? folder(u32(main.get(0x8825).at)) : new Map(),
      // Taken, else digitized, else changed.
      when = exif.get(0x9003) || exif.get(0x9004) || main.get(0x132),
      m = when && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(text(d, base + when.at, 19)),
      time = m ? clock(...m.slice(1).map(Number)) : null;
    let place = {};
    if (gps.has(2) && gps.has(4)) {
      const sign = (tag, minus) => (gps.has(tag) && text(d, base + gps.get(tag).at, 1) === minus ? -1 : 1);
      place = spot(degrees(gps.get(2)) * sign(1, 'S'), degrees(gps.get(4)) * sign(3, 'W'));
    }
    return { ...(time !== null && { time }), ...place };
  } catch {
    return {}; // A damaged block.
  }
}
/** The Exif block of a JPEG. */
function fromJpeg(d) {
  for (let i = 2; i + 10 < d.byteLength && d.getUint8(i) === 0xff; i += 2 + d.getUint16(i + 2)) {
    const kind = d.getUint8(i + 1);
    if (kind === 0xe1 && text(d, i + 4, 6) === 'Exif\0\0') return readExif(d, i + 10);
    if (kind === 0xda) break;
  }
  return {};
}
/** HEIC, WebP and PNG keep the same block somewhere inside: find its start. */
function fromAnywhere(d) {
  const b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  for (let i = 0; i + 14 < b.length; i++) {
    const marked =
      (b[i] === 0x49 && b[i + 1] === 0x49 && b[i + 2] === 42 && !b[i + 3]) ||
      (b[i] === 0x4d && b[i + 1] === 0x4d && !b[i + 2] && b[i + 3] === 42);
    if (!marked) continue;
    const got = readExif(d, i);
    if (got.time !== undefined || got.lat !== undefined) return got;
  }
  return {};
}
/** Creation time and place of an MP4 or MOV. Its time is UTC: the place, else this device, tells the zone. */
function fromVideo(d) {
  const b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  let utc, place;
  for (let i = 0; i + 24 < b.length; i++) {
    if (utc === undefined && b[i] === 0x6d && text(d, i, 4) === 'mvhd') {
      const long = b[i + 4] === 1,
        seconds = long ? Number(d.getBigUint64(i + 8)) : d.getUint32(i + 8),
        at = (seconds - 2082844800) * 1000;
      if (seconds > 2082844800 + 6e8) utc = at;
    }
    // "+21.0285+105.8542/" in a box named (c)xyz, or in Apple's metadata.
    if (!place && (b[i] === 0x2b || b[i] === 0x2d)) {
      const m = /^([+-]\d{2}\.\d{2,8})([+-]\d{3}\.\d{2,8})/.exec(text(d, i, 26));
      if (m) place = spot(+m[1], +m[2]);
    }
    if (utc !== undefined && place) break;
  }
  if (utc === undefined) return { ...place };
  const zone =
    place?.lon === undefined
      ? -new Date(utc).getTimezoneOffset() * 60000
      : Math.round(place.lon / 15) * 3600000;
  return { time: utc + zone, ...place };
}
/** A date in the names cameras and chat apps give: IMG_20261224_101500.jpg, PXL_..., 2026-12-24 10.15.00.png */
export const dateInName = name => fromName(name)?.time ?? null;
function fromName(name) {
  const m =
    /(?:^|\D)(20\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_. ]+(?:at )?([01]\d|2[0-3])[-_.]?([0-5]\d)[-_.]?([0-5]\d))?/.exec(
      name,
    );
  // Without a time: noon, so that it stays among the photos of that day.
  const time = m && clock(+m[1], +m[2], +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0));
  return m && time !== null ? { time, exact: !!m[4] } : null;
}
const HEAD = 1 << 18;
/**
 * { time, lat, lon, guess, exact } of a file. `time` is wall clock time in milliseconds; `guess` is true when it only
 * comes from the file's date, `exact` when the clock of the place told the hour: not for videos, whose zone is worked
 * out, nor for names that hold only a day. Missing parts are left out.
 */
export async function photoInfo(file) {
  const video = /^video\//.test(file.type) || /\.(mp4|mov|m4v)$/i.test(file.name);
  let got = {};
  try {
    const head = new DataView(await file.slice(0, HEAD).arrayBuffer());
    if (video) {
      got = fromVideo(head);
      if (got.time === undefined && file.size > HEAD)
        got = fromVideo(new DataView(await file.slice(-(4 << 20)).arrayBuffer()));
    } else if (head.byteLength > 4 && head.getUint16(0) === 0xffd8) got = fromJpeg(head);
    else
      got = fromAnywhere(file.size <= HEAD ? head : new DataView(await file.slice(0, 2 << 20).arrayBuffer()));
    if (got.time !== undefined && !video) got.exact = true;
  } catch (e) {
    console.warn('No date read from', file.name, e);
  }
  if (got.time === undefined) {
    const named = fromName(file.name);
    if (named) Object.assign(got, { time: named.time, ...(named.exact && !video && { exact: true }) });
    else if (file.lastModified) {
      const at = new Date(file.lastModified);
      Object.assign(got, { time: at.getTime() - at.getTimezoneOffset() * 60000, guess: true });
    }
  }
  return got;
}
