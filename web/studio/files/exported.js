// Finished videos: the buttons beside one and what they do, in the editor and on the page of all videos.
import { mark, t as T } from '/web/i18n.js';
import { api, confirmBox, dialog, esc, say, size } from '../base.js';

const canShare = () => window.TA?.share || window.WEB?.canShare;
/** Watch, share, download, delete. The first, second and last have data-act with the file in data-v. */
export const videoButtons = (id, file) =>
  `<button class="btn" data-act="watch" data-v="${esc(file)}" data-icon="watch">${T('ex.watch')}</button>` +
  (canShare()
    ? `<button class="btn" data-act="share" data-v="${esc(file)}" data-icon="share">${T('share.btn')}</button>`
    : '') +
  `<a class="btn" data-icon="download" href="/projects/${id}/exports/${esc(file)}?download" download>${T('ex.download')}</a>` +
  `<button class="btn gear" data-act="dropvideo" data-v="${esc(file)}" data-icon="delete" ` +
  `aria-label="${T('videos.drop')}" title="${T('videos.drop')}"></button>`;

export const watchVideo = (id, file) =>
  dialog(
    `<div class="in"><video controls autoplay src="/projects/${id}/exports/${esc(file)}"></video>` +
      `<div class="foot"><button class="btn" data-close${mark('btn.close')}></button></div></div>`,
  );
export async function shareVideo(id, file) {
  if (!(await (window.WEB ? window.WEB.share(id, file) : window.TA.share(file)))) say('share.gone');
}
/** True when the video was deleted. */
export async function dropVideo(id, { file, size: bytes }) {
  const vars = { file, size: size(bytes) };
  if (!(await confirmBox('videos.dropTitle', 'videos.dropText', 'videos.drop', vars))) return false;
  await api(`/api/projects/${id}/export/${file}`, 'DELETE');
  return true;
}
