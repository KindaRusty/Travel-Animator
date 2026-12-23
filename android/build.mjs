// Builds the Android app without Gradle, using the tools in tools/android (JDK 17 and Android SDK 35):
//   node android/build.mjs          dist/TravelAnimator.apk, signed for installing
//   node android/build.mjs --debug  dist/TravelAnimator-debug.apk, whose page can be inspected over USB
// The signing key is made on the first run in android/key. Keep that folder: phones accept an update
// only when it is signed with the same key.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const at = (...p) => path.join(root, ...p);
const tools = process.env.ANDROID_TOOLS || at('tools/android');
const sdk = path.join(tools, 'sdk/build-tools/35.0.0');
const platform = path.join(tools, 'sdk/platforms/android-35/android.jar');
const debug = process.argv.includes('--debug');
const work = at('build', debug ? 'apk-debug' : 'apk');
const info = JSON.parse(fs.readFileSync(at('package.json'), 'utf8'));
const version = process.env.TEST_VERSION || info.version;
const repo = info.repository.replace(/^github:/, '');
// Test builds ask a server on the computer (adb reverse) instead of GitHub. See docs/RELEASING.md.
const test = process.env.TEST_PORT ? `http://127.0.0.1:${+process.env.TEST_PORT}/` : '';
const [major, minor, patch] = version.split('.').map(Number);
const env = { ...process.env, JAVA_HOME: path.join(tools, 'jdk') };
const run = (exe, ...args) =>
  execFileSync(exe, args, { cwd: work, env, stdio: ['ignore', 'inherit', 'inherit'] });
const java = (name, ...args) => run(path.join(tools, 'jdk/bin', name + '.exe'), ...args);

fs.mkdirSync(path.join(work, 'classes'), { recursive: true });
fs.mkdirSync(path.join(work, 'assets'), { recursive: true });
fs.mkdirSync(at('dist'), { recursive: true });
execFileSync(process.execPath, [at('tools/build-www.mjs'), at('build/www')], { stdio: 'inherit' });
fs.rmSync(path.join(work, 'assets/www'), { recursive: true, force: true });
fs.cpSync(at('build/www'), path.join(work, 'assets/www'), { recursive: true });

const key64 = fs
  .readFileSync(at('desktop/update-key.pub.pem'), 'utf8')
  .replace(/-----[^-]+-----/g, '')
  .replace(/\s/g, '');
fs.writeFileSync(
  path.join(work, 'Config.java'),
  `package vn.travelanimator;

/** Made by android/build.mjs. */
final class Config {
    static final String VERSION = "${version}";
    static final String TEST = "${test}";
    static final String LATEST = "${test ? test + 'latest/' : `https://github.com/${repo}/releases/latest/download/`}";
    static final String FILES = "${test || `https://github.com/${repo}/releases/download/`}";
    static final String KEY = "${key64}";
}
`,
);
const manifest = fs.readFileSync(at('android/AndroidManifest.xml'), 'utf8');
fs.writeFileSync(
  path.join(work, 'AndroidManifest.xml'),
  test ? manifest.replace('<application', '<application android:usesCleartextTraffic="true"') : manifest,
);

run(path.join(sdk, 'aapt2.exe'), 'compile', '--dir', at('android/res'), '-o', 'res.zip');
// prettier-ignore
run(path.join(sdk, 'aapt2.exe'), 'link', '-o', 'app.apk', '-I', platform, '--manifest', 'AndroidManifest.xml',
  '--replace-version', '--version-name', version, '--version-code', String(major * 10000 + minor * 100 + patch),
  ...(debug ? ['--debug-mode'] : []), 'res.zip');
// prettier-ignore
java('javac', '-nowarn', '--release', '11', '-encoding', 'utf8', '-classpath', platform, '-d', 'classes',
  ...['MainActivity', 'Encoder', 'Updater', 'InstallResult'].map(n => at(`android/src/vn/travelanimator/${n}.java`)),
  'Config.java');
const classes = fs
  .readdirSync(path.join(work, 'classes'), { recursive: true })
  .filter(f => f.endsWith('.class'))
  .map(f => path.join('classes', f));
// prettier-ignore
java('java', '-cp', path.join(sdk, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '29',
  '--lib', platform, '--output', '.', ...classes);
// aapt2 writes backslashes into the names of assets on Windows, which Android cannot find: use jar.
java('jar', '--update', '--file', 'app.apk', '--no-manifest', 'classes.dex', 'assets');
run(path.join(sdk, 'zipalign.exe'), '-f', '-p', '4', 'app.apk', 'aligned.apk');

const key = at('android/key/release.keystore'),
  pass = at('android/key/password.txt');
if (!fs.existsSync(key)) {
  fs.mkdirSync(path.dirname(key), { recursive: true });
  fs.writeFileSync(pass, crypto.randomBytes(18).toString('hex'));
  // prettier-ignore
  java('keytool', '-genkeypair', '-keystore', key, '-storepass:file', pass, '-keypass:file', pass, '-alias', 'app',
    '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10950', '-dname', 'CN=Travel Animator');
}
const apk = at('dist', debug ? 'TravelAnimator-debug.apk' : 'TravelAnimator.apk');
// prettier-ignore
java('java', '-jar', path.join(sdk, 'lib/apksigner.jar'), 'sign', '--ks', key, '--ks-key-alias', 'app',
  '--ks-pass', `file:${pass}`, '--out', apk, 'aligned.apk');
console.log(`built ${apk} (${(fs.statSync(apk).size / 1e6).toFixed(1)} MB)`);
