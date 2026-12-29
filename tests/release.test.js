// Updates of the two apps: the signature format, and private keys that must stay out of the repository.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, tempDir } from './helpers.js';
import { writeUpdate } from '../desktop/release.mjs';

test('update.txt is signed and any change breaks the signature', () => {
  const dir = tempDir(),
    { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  process.env.TEST_PORT = '1'; // A key of the test, not the owner's.
  try {
    writeUpdate(dir, Buffer.from('installer'), '1.2.3', { key: privateKey });
    writeUpdate(dir, Buffer.from('apk'), '1.2.3', { key: privateKey, android: true });
    assert.match(
      fs.readFileSync(path.join(dir, 'update-android.txt'), 'utf8'),
      /^TravelAnimator android\nversion=1\.2\.3\nfile=\S+\.apk\nsize=3\n/,
    );
    const text = fs.readFileSync(path.join(dir, 'update.txt')),
      sig = Buffer.from(fs.readFileSync(path.join(dir, 'update.sig'), 'utf8').trim(), 'hex'),
      ok = data => crypto.verify('sha256', data, { key: publicKey, dsaEncoding: 'ieee-p1363' }, sig);
    assert.match(
      String(text),
      /^TravelAnimator windows\nversion=1\.2\.3\nfile=\S+\.exe\nsize=9\nsha256=[0-9a-f]{64}\n$/,
    );
    assert.equal(sig.length, 64);
    assert.ok(ok(text));
    assert.ok(!ok(Buffer.from(String(text).replace('1.2.3', '1.2.4'))));
  } finally {
    delete process.env.TEST_PORT;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('private keys are ignored by git', () => {
  for (const f of ['desktop/key/update-key.pem', 'android/key/release.keystore', 'android/key/password.txt'])
    assert.equal(execFileSync('git', ['check-ignore', f], { cwd: ROOT }).toString().trim(), f);
});

test('the apps are packed with every map file that the drawing engine asks for', () => {
  const engine = path.join(ROOT, 'web/engine'),
    code = fs.readdirSync(engine).map(f => fs.readFileSync(path.join(engine, f), 'utf8')),
    files = new Set(code.join('\n').match(/(?<=\/assets\/)[\w/]+\.\w+/g));
  assert.ok(files.size);
  for (const script of ['desktop/pack.mjs', 'tools/build-www.mjs']) {
    const packs = fs.readFileSync(path.join(ROOT, script), 'utf8');
    for (const f of files) assert.ok(packs.includes(`'${f}'`), `${script} leaves out ${f}`);
  }
  // The sharp parts are asked for by name; the version without a server takes the whole folder of half sizes.
  const packs = fs.readFileSync(path.join(ROOT, 'desktop/pack.mjs'), 'utf8'),
    parts = /SHARP_PARTS = {([^}]*)}/.exec(fs.readFileSync(path.join(engine, 'scene.js'), 'utf8'))[1];
  for (const [, name] of [...parts.matchAll(/(\w+):/g), ['', 'relief']])
    assert.ok(packs.includes(`'${name}'`), `pack.mjs leaves out ${name}`);
});

test('git leaves out no source file', () => {
  // A rule for private photos once hid the folder web/studio/photos.
  const hidden = execFileSync('git', ['ls-files', '-oi', '--exclude-standard', 'web', 'server', 'tests'], {
    cwd: ROOT,
  });
  assert.equal(String(hidden), '');
});
