// Baut runde6.html (eine Datei, ohne Netz) aus src6/*. Aufruf: node src6/build.mjs
// Symbole: quellen/phosphor-regular/*.svg (Phosphor Regular, MIT). Bilder: bilder/*.jpg werden als data-URI eingebettet.
import fs from 'fs';
const here = new URL('./', import.meta.url), root = new URL('../', import.meta.url);
const r = p => fs.readFileSync(new URL(p, here), 'utf8');
const ICONS = {};
for (const f of fs.readdirSync(new URL('quellen/phosphor-regular/', root))) {
	const s = fs.readFileSync(new URL('quellen/phosphor-regular/' + f, root), 'utf8');
	ICONS[f.replace('.svg', '')] = [...s.matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
}
const img = f => 'data:image/jpeg;base64,' + fs.readFileSync(new URL('bilder/' + f, root)).toString('base64');
const SRC = { mauer: img('mauerfall-checkpoint-charlie.jpg'), mond: img('mondlandung-aldrin.jpg') };
const data = `const ICONS = ${JSON.stringify(ICONS)};\nconst IMGS = {}; const IMG_SRC = ${JSON.stringify(SRC)};\nfor (const k in IMG_SRC) { const im = new Image(); im.src = IMG_SRC[k]; IMGS[k] = im; }`;
let out = r('shell.html').replace('/*CSS*/', () => r('page.css')).replace('/*DATA*/', () => data);
for (const [k, f] of [['SCENE', 'scene.js'], ['CHROME', 'chrome.js'], ['ZEITPLAN', 'zeitplan.js'], ['ZEITSTRAHL', 'zeitstrahl.js'], ['PARTS', 'parts6.js'], ['FLOWS', 'flows6.js'], ['ANLEGEN', 'anlegen6.js'], ['DEMO', 'demo6.js'], ['APP', 'app.js']]) out = out.replace(`/*${k}*/`, () => r(f));
fs.writeFileSync(new URL('runde6.html', root), out);
console.log('runde6.html', (out.length / 1024).toFixed(0) + ' KB');
