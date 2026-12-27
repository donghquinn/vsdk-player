// Checks the built package the way users load it: ESM, CommonJS and the
// script-tag build. Run after `npm run build`.
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const fail = (msg) => { console.error('smoke: ' + msg); process.exit(1); };

const esm = await import('vsdk-player');
const esmReact = await import('vsdk-player/react');
const cjs = require('vsdk-player');
const cjsReact = require('vsdk-player/react');
for (const [name, mod] of Object.entries({ esm, esmReact, cjs, cjsReact })) {
  if (typeof mod.VideoPlayer !== 'function' && typeof mod.VideoPlayer !== 'object') fail(`${name} has no VideoPlayer`);
}
if (typeof esm.formatTime !== 'function' || !esm.DEFAULT_LABELS?.player) fail('core exports are missing');

const standalone = await readFile(new URL('../dist/vsdk-player.min.js', import.meta.url), 'utf8');
if (!standalone.startsWith('var VsdkPlayer=')) fail('dist/vsdk-player.min.js does not define window.VsdkPlayer');

console.log('smoke: ESM, CommonJS, React and standalone builds load');
