// Still pictures at full size: the cover of a post, and the poster of the trip. The same page as for an export draws
// them.
import { fault } from '/web/shared.js';

/** Opens that page for project `id`, gives it to `draw`, and closes it again. */
async function withPage(id, lang, draw) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;left:-9999px;width:1080px;height:1920px;border:0;visibility:hidden';
  const src = `/api/projects/${id}`;
  frame.src = `/web/capture.html?src=${encodeURIComponent(src)}&lang=${lang}`;
  document.body.append(frame);
  try {
    const page = frame.contentWindow,
      until = performance.now() + 60000;
    while (!page.READY) {
      if (page.PAGE_ERROR) throw fault(page.PAGE_ERROR.code, page.PAGE_ERROR.params);
      if (performance.now() > until) throw fault('cover.failed');
      await new Promise(r => setTimeout(r, 60));
    }
    return await draw(page);
  } finally {
    frame.contentWindow?.finish?.();
    frame.remove();
  }
}
/** JPEG of project `id` at `seconds`, 1080 x 1920. */
export const coverPicture = (id, lang, seconds) =>
  withPage(id, lang, async page => {
    const text = await page.frame(seconds, 0.95);
    return (await fetch('data:image/jpeg;base64,' + text)).blob();
  });
/** JPEG of the poster of project `id`; `kind` is one of POSTERS in web/engine/poster.js. */
export const posterPicture = (id, lang, kind) =>
  withPage(
    id,
    lang,
    page =>
      new Promise((done, fail) =>
        page.poster(kind).toBlob(b => (b ? done(b) : fail(fault('cover.failed'))), 'image/jpeg', 0.94),
      ),
  );
