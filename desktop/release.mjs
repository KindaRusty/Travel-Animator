// Versions and signatures of the Windows app.
//   node desktop/release.mjs prepare <build folder>   version.h, update_key.h and setup.rc for the compiler
//   node desktop/release.mjs sign                     dist/release: everything a GitHub release needs
// The first run makes the signing key. desktop/key/update-key.pem is private: whoever has it can make
// updates that every installed app accepts. It must stay off GitHub, with a copy in a safe place.
// See docs/RELEASING.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const info = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
const version = process.env.TEST_VERSION || info.version;
const repo = info.repository.replace(/^github:/, '');
const PRIVATE = at('desktop/key/update-key.pem'),
  PUBLIC = at('desktop/update-key.pub.pem');
const NAME = 'TravelAnimator-Setup.exe';
if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version))
  throw new Error('package.json: version must look like 1.2.3');

function makeKey() {
  if (fs.existsSync(PUBLIC)) return;
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  fs.mkdirSync(path.dirname(PRIVATE), { recursive: true });
  // Never replaces a key: installed apps accept only the one they were built with.
  fs.writeFileSync(PRIVATE, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx' });
  fs.writeFileSync(PUBLIC, pair.publicKey.export({ type: 'spki', format: 'pem' }));
  console.log('New signing key: desktop/key/update-key.pem. Keep a copy somewhere safe.');
}

function prepare(out) {
  makeKey();
  const jwk = crypto.createPublicKey(fs.readFileSync(PUBLIC)).export({ format: 'jwk' });
  const point = Buffer.concat([jwk.x, jwk.y].map(v => Buffer.from(v, 'base64url')));
  const bytes = [...point].map(b => '0x' + b.toString(16).padStart(2, '0')).join(', ');
  const test = process.env.TEST_PORT ? `#define UPDATE_TEST L"${+process.env.TEST_PORT}"\n` : '';
  const write = (name, text) => fs.writeFileSync(path.join(out, name), text);
  write('update_key.h', `static const unsigned char kUpdateKey[64] = { ${bytes} };\n`);
  write(
    'version.h',
    `#pragma once\n#define APP_VERSION "${version}"\n` +
      `#define APP_VERSION_NUMBERS ${version.replaceAll('.', ',')},0\n#define UPDATE_REPO L"${repo}"\n${test}`,
  );
  fs.copyFileSync(at('desktop/setup.rc'), path.join(out, 'setup.rc'));
}

function sign() {
  const tracked = execFileSync('git', ['ls-files', 'desktop/key', 'android/key'], { cwd: root }).toString();
  if (tracked) throw new Error('A private key is part of the repository:\n' + tracked);
  const header = fs.readFileSync(at('build/desktop/version.h'), 'utf8');
  if (header.includes('UPDATE_TEST')) throw new Error('This is a test build. Run desktop\\build.bat again.');
  if (!header.includes(`"${version}"`))
    throw new Error('The version in package.json changed. Run desktop\\build.bat again.');
  const out = at('dist/release');
  fs.mkdirSync(out, { recursive: true });
  const data = fs.readFileSync(at('dist', NAME));
  const sums = [[NAME, data]];
  fs.writeFileSync(path.join(out, NAME), data);
  const apk = at('dist/TravelAnimator.apk');
  if (fs.existsSync(apk)) {
    sums.push(['TravelAnimator.apk', fs.readFileSync(apk)]);
    fs.copyFileSync(apk, path.join(out, 'TravelAnimator.apk'));
  }
  writeUpdate(out, data, version);
  const hash = d => crypto.createHash('sha256').update(d).digest('hex');
  fs.writeFileSync(path.join(out, 'SHA256SUMS.txt'), sums.map(([n, d]) => `${hash(d)}  ${n}\n`).join(''));
  console.log(`dist/release is ready for v${version} of ${repo}`);
}

/** update.txt describes the installer, update.sig proves that it comes from the owner of the key. */
export function writeUpdate(out, data, v, key = fs.readFileSync(PRIVATE)) {
  const sha256 = crypto.createHash('sha256').update(data).digest('hex');
  const text = `TravelAnimator windows\nversion=${v}\nfile=${NAME}\nsize=${data.length}\nsha256=${sha256}\n`;
  const sig = crypto.sign('sha256', Buffer.from(text), { key, dsaEncoding: 'ieee-p1363' });
  const der = k => crypto.createPublicKey(k).export({ type: 'spki', format: 'der' }).toString('base64');
  if (!process.env.TEST_PORT && der(key) !== der(fs.readFileSync(PUBLIC)))
    throw new Error('desktop/key/update-key.pem does not belong to desktop/update-key.pub.pem');
  fs.writeFileSync(path.join(out, 'update.txt'), text);
  fs.writeFileSync(path.join(out, 'update.sig'), sig.toString('hex') + '\n');
}

if (process.argv[2] === 'prepare') prepare(process.argv[3]);
if (process.argv[2] === 'sign') sign();
