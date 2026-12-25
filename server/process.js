// Running other programs; ffmpeg is the one used most.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fault } from '../web/shared.js';
import { ROOT } from './paths.js';

const BIN = path.join(ROOT, 'tools/pylib/imageio_ffmpeg/binaries');
const ffmpegName = fs.readdirSync(BIN).find(f => f.endsWith('.exe'));
export const FFMPEG = path.join(BIN, ffmpegName);

/** Writes the sound of any input as raw samples for mix-worker.js: 48 kHz, stereo, 32 bit float. */
export const toSamples = (input, output, signal) =>
  run(
    FFMPEG,
    [
      '-v',
      'error',
      '-y',
      ...input,
      '-vn',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-c:a',
      'pcm_f32le',
      '-f',
      'f32le',
      output,
    ],
    { signal },
  );

/** Runs a program and resolves with its stdout; a non-zero exit rejects with the end of stderr. */
export function run(cmd, args, { signal } = {}) {
  return new Promise((ok, no) => {
    const child = spawn(cmd, args, { windowsHide: true, signal });
    let out = '';
    let err = '';
    child.stdout.on('data', chunk => (out += chunk));
    child.stderr.on('data', chunk => (err += chunk));
    child.on('error', no);
    child.on('close', status => {
      if (!status) return ok(out);
      const details = err.trim().slice(-400);
      no(fault('e.command', { command: path.basename(cmd), status, details }));
    });
  });
}
