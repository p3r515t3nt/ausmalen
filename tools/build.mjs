// Baut die App-Daten aus den Ausmalbildern:
//   app/pictures.js              – alle geprüften Bilder
//   app/sw.js                    – Offline-Cache (Version = Hash des Inhalts)
//   app/manifest.webmanifest     – App-Manifest
//   app/icons/*.png              – App-Icons
//   dist/Ausmalen-fuer-Kinder.html – alles in einer einzigen Datei (zum Weitergeben ohne Server)
// Aufruf: node tools/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, PICTURES_DIR, checkFile, serialize, titleOf, renderPng } from './svglib.mjs';
import { CATEGORIES } from './categories.mjs';

const APP = path.join(ROOT, 'app');
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(path.join(APP, 'icons'), { recursive: true });
fs.mkdirSync(DIST, { recursive: true });

// ---- Bilder -------------------------------------------------------------------
const num = (s) => s.replace(/-?\d*\.\d+/g, (m) => String(Math.round(parseFloat(m) * 10) / 10));
const pics = [];
const skipped = [];
for (const cat of CATEGORIES) {
  const dir = path.join(PICTURES_DIR, cat.id);
  if (!fs.existsSync(dir)) continue;
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
  names.sort((a, b) => ((cat.pics.indexOf(a) + 1 || 999) - (cat.pics.indexOf(b) + 1 || 999)) || a.localeCompare(b));
  for (const name of names) {
    const file = path.join(dir, `${name}.svg`);
    const res = checkFile(file);
    if (res.errors.length) {
      skipped.push(`${cat.id}/${name}: ${res.errors[0]}`);
      continue;
    }
    const state = { i: 0 };
    const inner = res.svg.children
      .filter((c) => c.tag !== 'title')
      .map((c) => serialize(c, (node, attrs, st) => {
        if (attrs['data-c'] !== undefined) attrs['data-i'] = String(st.i++);
        for (const k of ['d', 'points', 'transform']) if (attrs[k]) attrs[k] = num(attrs[k]).replace(/\s+/g, ' ').trim();
        return attrs;
      }, state))
      .join('');
    // h: Kennung der Flächen-Struktur – ändert sich ein Bild, passen gespeicherte Farben nicht mehr und werden verworfen
    const h = crypto.createHash('sha1').update(inner).digest('hex').slice(0, 6);
    pics.push({ id: `${cat.id}/${name}`, cat: cat.id, name: titleOf(res.svg), bg: res.svg.attrs['data-bg'] || '#dff3ff', n: state.i, h, svg: inner });
  }
}
const cats = CATEGORIES.map(({ id, name, emoji, color }) => ({ id, name, emoji, color })).filter((c) => pics.some((p) => p.cat === c.id));

// ---- Icon ---------------------------------------------------------------------
const iconArt = `
  <g fill="none" stroke="#2b2b2b" stroke-width="16" stroke-linejoin="round" stroke-linecap="round">
    <polygon points="250,150 300,60 345,140" fill="#ff8a1f"/>
    <polygon points="335,128 395,52 430,140" fill="#ffd21f"/>
    <polygon points="420,150 485,100 490,190" fill="#ff5d8f"/>
    <ellipse cx="310" cy="300" rx="215" ry="175" fill="#6fd24a"/>
    <ellipse cx="205" cy="345" rx="150" ry="105" fill="#8be06a"/>
    <circle cx="300" cy="225" r="62" fill="#fff"/>
    <circle cx="288" cy="232" r="31" fill="#2b2b2b" stroke="none"/>
    <circle cx="300" cy="220" r="10" fill="#fff" stroke="none"/>
    <path d="M110 372 Q200 440 300 372"/>
    <circle cx="120" cy="318" r="7" fill="#2b2b2b" stroke="none"/>
    <circle cx="160" cy="312" r="7" fill="#2b2b2b" stroke="none"/>
    <g transform="rotate(-38 420 470)">
      <rect x="300" y="430" width="230" height="84" rx="16" fill="#e53935"/>
      <rect x="352" y="430" width="92" height="84" fill="#fff" stroke="none" fill-opacity=".45"/>
      <path d="M300 440 L226 472 L300 504 Z" fill="#f7cfa6"/>
      <path d="M252 461 L226 472 L252 483 Z" fill="#e53935" stroke="none"/>
    </g>
  </g>`;
const iconSvg = (pad, round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640">
  <rect width="640" height="640" rx="${round}" fill="#ffc533"/>
  <circle cx="110" cy="96" r="70" fill="#ffe08a"/><circle cx="560" cy="560" r="110" fill="#ffb21f"/>
  <g transform="translate(320 320) scale(${pad}) translate(-320 -300)">${iconArt}</g>
</svg>`;
const writeIcon = (name, size, pad, round) => fs.writeFileSync(path.join(APP, 'icons', name), renderPng(iconSvg(pad, round), size).asPng());
writeIcon('icon-192.png', 192, 0.98, 120);
writeIcon('icon-512.png', 512, 0.98, 120);
writeIcon('maskable-512.png', 512, 0.74, 0);
writeIcon('apple-touch-icon.png', 180, 0.92, 0);
fs.writeFileSync(path.join(APP, 'icons', 'icon.svg'), iconSvg(0.98, 120));

// ---- Manifest -----------------------------------------------------------------
const manifest = {
  name: 'Ausmalen für Amanda, Adam, David und das Baby',
  short_name: 'Ausmalen',
  description: 'Ausmalbilder für Amanda, Adam, David und das Baby: antippen und ausmalen.',
  lang: 'de',
  start_url: './index.html',
  scope: './',
  // 'standalone' statt 'fullscreen': Vollbild verschiebt auf Android-Handys mit Kamera-Aussparung die Tipp-Punkte
  display: 'standalone',
  orientation: 'any',
  background_color: '#d9f4ff',
  theme_color: '#ffb703',
  categories: ['kids', 'education', 'entertainment'],
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};
fs.writeFileSync(path.join(APP, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));

// ---- pictures.js + Version ------------------------------------------------------
const read = (f) => fs.readFileSync(path.join(APP, f), 'utf8');
const body = JSON.stringify({ cats, pics });
const hash = crypto.createHash('sha1')
  .update(body).update(read('app.js')).update(read('style.css')).update(read('index.html')).update(JSON.stringify(manifest))
  .digest('hex').slice(0, 8);
const data = { v: hash, cats, pics };
const picturesJs = `/* automatisch erzeugt von tools/build.mjs – nicht von Hand ändern */\nwindow.AUSMALEN=${JSON.stringify(data)};\n`;
fs.writeFileSync(path.join(APP, 'pictures.js'), picturesJs);

// ---- Service Worker -------------------------------------------------------------
const assets = ['./', 'index.html', 'style.css', 'app.js', 'pictures.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
const sw = `/* automatisch erzeugt von tools/build.mjs */
const CACHE = 'ausmalen-${hash}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', (e) => {
  // cache: 'reload' – immer frisch vom Server holen, nie eine alte Datei aus dem Browser-Zwischenspeicher übernehmen
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ausmalen-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match('index.html')))
  );
});
`;
fs.writeFileSync(path.join(APP, 'sw.js'), sw);

// ---- Einzeldatei ------------------------------------------------------------------
const icon64 = fs.readFileSync(path.join(APP, 'icons', 'icon-192.png')).toString('base64');
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');
let single = read('index.html')
  .replace(/<link rel="manifest"[^>]*>\s*/, '')
  .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/png" href="data:image/png;base64,${icon64}">`)
  .replace(/<link rel="apple-touch-icon"[^>]*>/, `<link rel="apple-touch-icon" href="data:image/png;base64,${icon64}">`)
  .replace(/<link rel="stylesheet" href="style.css">/, () => `<style>\n${read('style.css')}\n</style>`)
  .replace(/<script src="pictures.js"><\/script>/, () => `<script>\n${safe(picturesJs)}\n</script>`)
  .replace(/<script src="app.js"><\/script>/, () => `<script>\n${safe(read('app.js'))}\n</script>`);
fs.writeFileSync(path.join(DIST, 'Ausmalen-fuer-Kinder.html'), single);

// ---- Bericht -------------------------------------------------------------------
const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + ' kB';
console.log(`Version ${hash}: ${pics.length} Bilder in ${cats.length} Kategorien`);
for (const c of cats) console.log(`  ${c.emoji} ${c.name}: ${pics.filter((p) => p.cat === c.id).length}`);
console.log(`app/pictures.js ${kb(path.join(APP, 'pictures.js'))}, dist/Ausmalen-fuer-Kinder.html ${kb(path.join(DIST, 'Ausmalen-fuer-Kinder.html'))}`);
if (skipped.length) {
  console.log(`\nÜBERSPRUNGEN (${skipped.length}) – Fehler im Bild:`);
  skipped.forEach((s) => console.log('  ' + s));
}
