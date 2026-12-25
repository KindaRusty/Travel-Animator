// Uploaded files: checked while they arrive, then kept in the project's media folder.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { uploadKind } from '../web/server-rules.js';
import { MIN_CLIP, MAX_VIDEO_SECONDS } from '../web/shared.js';
import { Bad } from './errors.js';
import { projectPath } from './paths.js';
import { FFMPEG, run } from './process.js';
import { loadProject } from './projects.js';
import * as video from './video.js';

/** Streams one uploaded file into the project's media folder after checking size and content. */
export async function upload(req, res, id, kind) {
  loadProject(id);
  const rules = uploadKind(kind);
  if (!rules) throw new Bad('e.kind');
  const tmp = projectPath(id, 'media', `.${crypto.randomUUID()}.up`);
  let received = 0;
  const max = rules.max * 2 ** 20;
  try {
    await pipeline(
      req,
      new Transform({
        transform(c, _, cb) {
          received += c.length;
          received > max ? cb(new Bad('e.tooBig', 413, { n: rules.max })) : cb(null, c);
        },
      }),
      fs.createWriteStream(tmp),
    );
    const head = Buffer.alloc(16),
      fd = fs.openSync(tmp, 'r');
    fs.readSync(fd, head, 0, 16, 0);
    fs.closeSync(fd);
    const start = head.toString('latin1');
    const ext = Object.keys(rules.exts).find(e => rules.exts[e](start));
    if (!ext) throw new Bad('e.format');
    if (kind === 'audio')
      await run(FFMPEG, ['-v', 'error', '-t', '1', '-i', tmp, '-vn', '-f', 'null', '-']).catch(() => {
        throw new Bad('e.badAudio');
      });
    const file = `${kind[0]}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    let info = {};
    if (kind === 'video') {
      const { dur, w, h, hasAudio } = await video.probe(tmp).catch(() => {
        throw new Bad('e.badVideo');
      });
      if (dur < MIN_CLIP) throw new Bad('e.videoShort');
      if (dur > MAX_VIDEO_SECONDS) throw new Bad('e.videoLong');
      info = { dur: Math.floor(dur * 10 + 1e-6) / 10, w, h, hasAudio };
    }
    // Cancelled while being processed: leave no orphan file behind.
    if (res.destroyed) return {};
    fs.renameSync(tmp, projectPath(id, 'media', file));
    return { file, ...info };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
