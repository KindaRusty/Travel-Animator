// Copies the parts of node_modules that the page itself loads, with their licences.
import fs from 'node:fs';
import path from 'node:path';

const USED = {
  three: /^(build\/three\.(module|core)\.js|LICENSE)$/,
  'topojson-client': /^(dist\/topojson-client\.min\.js|LICENSE.*)$/,
  'world-atlas': /^(countries-.*\.json|LICENSE.*)$/,
  'flag-icons': /^(flags\/4x3\/.*|LICENSE)$/,
  'heic-to': /^(dist\/heic-to\.js|LICENSE.*)$/,
};
export function webModules(root, target) {
  const used = { ...USED };
  // Every weight of the bundled fonts, woff2 only: all supported browsers read it.
  for (const f of fs.readdirSync(path.join(root, 'node_modules/@fontsource')))
    used[`@fontsource/${f}`] = /^(\d00\.css|files\/.*-normal\.woff2|LICENSE)$/;
  for (const [name, wanted] of Object.entries(used)) {
    const from = path.join(root, 'node_modules', name);
    for (const f of fs.readdirSync(from, { recursive: true })) {
      const rel = f.replaceAll('\\', '/');
      if (!wanted.test(rel) || !fs.statSync(path.join(from, f)).isFile()) continue;
      const to = path.join(target, 'node_modules', name, f);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(from, f), to);
    }
  }
}
