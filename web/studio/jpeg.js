// Making JPEG files from pictures.
/** A canvas of w x h; `read` when its pixels are wanted back, which keeps it off the graphics chip. */
export function canvas(w, h, read = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: read })];
}
/**
 * A JPEG of a canvas. toBlob() and convertToBlob() wait until the browser is idle, in Android's WebView up to
 * 4 seconds for every picture; toDataURL() answers at once.
 */
export async function jpeg(c, quality) {
  const text = c.toDataURL('image/jpeg', quality),
    bytes = atob(text.slice(text.indexOf(',') + 1)),
    data = new Uint8Array(bytes.length);
  for (let i = 0; i < data.length; i++) data[i] = bytes.charCodeAt(i);
  return new Blob([data], { type: 'image/jpeg' });
}
