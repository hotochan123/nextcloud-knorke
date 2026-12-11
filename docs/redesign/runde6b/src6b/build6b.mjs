// Baut runde6b.html (eine Datei, ohne Netz) aus basis/src6 (Runde 6, unverändert) und src6b. Aufruf: node src6b/build6b.mjs
import fs from 'fs';
const root = new URL('../', import.meta.url), basis = new URL('basis/', root);
const r = (base, p) => fs.readFileSync(new URL(p, base), 'utf8');
const ICONS = {};
for (const f of fs.readdirSync(new URL('quellen/phosphor-regular/', basis))) ICONS[f.replace('.svg', '')] = [...r(basis, 'quellen/phosphor-regular/' + f).matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
const img = f => 'data:image/jpeg;base64,' + fs.readFileSync(new URL('bilder/' + f, basis)).toString('base64');
const SRC = { mauer: img('mauerfall-checkpoint-charlie.jpg'), mond: img('mondlandung-aldrin.jpg') };
const data = `const ICONS = ${JSON.stringify(ICONS)};\nconst IMGS = {}; const IMG_SRC = ${JSON.stringify(SRC)};\nfor (const k in IMG_SRC) { const im = new Image(); im.src = IMG_SRC[k]; IMGS[k] = im; }`;
const css = r(basis, 'src6/page.css') + '\n' + r(root, 'src6b/extra.css');
const js = [['basis', 'scene.js'], ['basis', 'chrome.js'], ['basis', 'zeitplan.js'], ['basis', 'zeitstrahl.js'], ['basis', 'parts6.js'], ['basis', 'flows6.js'], ['b', 'daten6b.js'], ['b', 'dicht6b.js'], ['b', 'rand6b.js'], ['b', 'seiten6b.js'], ['b', 'app6b.js']]
	.map(([w, f]) => `<script>${w === 'basis' ? r(basis, 'src6/' + f) : r(root, 'src6b/' + f)}</script>`).join('\n');
const out = r(root, 'src6b/shell6b.html').replace('/*CSS*/', () => css).replace('<!--JS-->', () => `<script>${data}</script>\n${js}`);
fs.writeFileSync(new URL('runde6b.html', root), out);
console.log('runde6b.html', (out.length / 1024).toFixed(0) + ' KB');
