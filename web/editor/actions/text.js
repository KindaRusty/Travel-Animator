// What the buttons of the Text tab do: titles, captions and fonts.
import { t as T } from '/web/i18n.js';
import { allMedia } from '/web/editor/controls.js';
import { state, update } from '/web/editor/state.js';
import { fault, isVideo, FONTS } from '/web/shared.js';
import { api, pickFile, say } from '/web/studio/base.js';
import { captionsFor } from '/web/studio/photos/captions.js';
import { photoInfo } from '/web/studio/photos/photo-info.js';
import { titlesFor } from '/web/studio/trip/titles.js';

const seenTimes = new Map();

export const textActs = {
  title: v =>
    update(
      p => {
        for (const l of p.export.langs) {
          const found = titlesFor(p, l).find(t => t.id === v);
          if (found) (p.title ??= {})[l] = found.text;
        }
      },
      { at: 'intro' },
    ),
  /** Captions from the time and place of each photo, where the person wrote none. */
  async captions() {
    const pid = state.project.id;
    // Photos added before the page noted their time still carry it, unless they were made smaller.
    await Promise.all(
      allMedia().map(async ({ m }) => {
        if (m.taken !== undefined || isVideo(m)) return;
        const file = await fetch(`/projects/${pid}/media/${m.file}`).then(r => r.blob());
        const { time, exact } = await photoInfo(new File([file], m.name || '', { lastModified: 0 }));
        if (exact) seenTimes.set(m.file, time);
      }),
    ).catch(e => console.warn(e));
    if (state.project?.id !== pid) return;
    let n = 0;
    update(
      p => {
        for (const s of p.stops) {
          for (const m of s.media)
            if (m.taken === undefined && seenTimes.has(m.file)) m.taken = seenTimes.get(m.file);
          for (const [m, text] of captionsFor(s.media, p.places[s.to], p.export.langs)) {
            m.caption = { ...m.caption, ...text };
            n++;
          }
        }
      },
      { at: 'keep' },
    );
    say(n ? 'cap.done' : 'cap.none', { n }, 6000);
  },
  font: v =>
    update(
      p => {
        p.style.font = v;
      },
      { at: 'keep' },
    ),
  async addfont() {
    const f = (await pickFile('.ttf,.otf,.woff,.woff2'))[0];
    if (!f) return;
    let name =
      f.name
        .replace(/\.\w+$/, '')
        .replace(/['"\\<>&]/g, '')
        .slice(0, 40)
        .trim() || T('font.mine');
    while ([...FONTS, ...state.project.fonts].some(q => q.name === name)) name += ' 2';
    const pid = state.project.id,
      { file } = await api(`/api/projects/${pid}/upload?kind=font`, 'POST', null, f),
      test = new FontFace(name, `url("/projects/${pid}/media/${file}")`);
    await test.load().catch(() => {
      throw fault('font.bad');
    });
    if (state.project?.id !== pid) return say('up.unfinished');
    document.fonts.add(test);
    const c = document.createElement('canvas').getContext('2d'),
      w = q => {
        c.font = `40px "${name}", ${q}`;
        return [...'\u1ebf\u1ee3\u1eef\u0111\u1eb7\u1ef9'].map(s => c.measureText(s).width).join();
      },
      full = w('monospace') === w('serif');
    update(
      p => {
        p.fonts.push({ name, file });
        p.style.font = name;
      },
      { at: 'keep' },
    );
    say(full ? 'font.added' : 'font.partial', { name }, 8000);
  },
};
