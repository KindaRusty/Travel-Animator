// A still picture of the video at full size, for the cover of a post. The same page as for an export draws it.
import { fault } from '/web/shared.js';

/** JPEG of project `id` at `seconds`, 1080 x 1920. */
export async function coverPicture(id, lang, seconds) {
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
    const text = await page.frame(seconds, 0.95);
    return await (await fetch('data:image/jpeg;base64,' + text)).blob();
  } finally {
    frame.remove();
  }
}
