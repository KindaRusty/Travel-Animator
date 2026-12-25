// Copies the parts of node_modules that the page itself loads, with their licences.
import fs from 'node:fs';
import path from 'node:path';
import { FONTS } from '../web/shared.js';
import { withoutComments } from './strip-comments.mjs';

const USED = {
  three: /^(build\/three\.(module|core)\.js|LICENSE)$/,
  'topojson-client': /^(dist\/topojson-client\.min\.js|LICENSE.*)$/,
  // loadWorld() in web/engine/geo.js asks for these two.
  'world-atlas': /^(countries-(10|50)m\.json|LICENSE.*)$/,
  // A place has a country of two letters (web/rules/project.js); 'xx' stands in for a missing flag.
  'flag-icons': /^(flags\/4x3\/[a-z]{2}\.svg|LICENSE)$/,
  'heic-to': /^(dist\/heic-to\.js|LICENSE.*)$/,
};
// Published without a minified build, and half comments.
const COMMENTED = /^node_modules\/three\/build\//;

/** The weights the page can ask for: those the fonts on offer have, and those index.html links. */
function fontWeights(root) {
  const weights = new Map(FONTS.map(f => [f.slug, new Set(f.weights)]));
  const page = fs.readFileSync(path.join(root, 'web/index.html'), 'utf8');
  for (const [, slug, weight] of page.matchAll(/@fontsource\/([\w-]+)\/(\d00)\.css/g))
    weights.get(slug).add(+weight);
  return weights;
}

export function webModules(root, target) {
  const used = { ...USED };
  // woff2 only: all supported browsers read it.
  for (const [slug, weights] of fontWeights(root)) {
    const w = [...weights].join('|');
    used[`@fontsource/${slug}`] = new RegExp(`^((${w})\\.css|files/.*-(${w})-normal\\.woff2|LICENSE)$`);
  }
  // Files an earlier build copied and this one does not want must not stay.
  fs.rmSync(path.join(target, 'node_modules'), { recursive: true, force: true });
  for (const [name, wanted] of Object.entries(used)) {
    const from = path.join(root, 'node_modules', name);
    for (const f of fs.readdirSync(from, { recursive: true })) {
      const rel = f.replaceAll('\\', '/');
      if (!wanted.test(rel) || !fs.statSync(path.join(from, f)).isFile()) continue;
      const to = path.join(target, 'node_modules', name, f);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      if (COMMENTED.test(`node_modules/${name}/${rel}`))
        fs.writeFileSync(to, withoutComments(fs.readFileSync(path.join(from, f), 'utf8')));
      else fs.copyFileSync(path.join(from, f), to);
    }
  }
}
