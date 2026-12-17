// Übersichtsblatt je Kategorie: alle Bilder nebeneinander (Linien + Vorschlagsfarben).
//   node tools/sheet.mjs            -> alle Kategorien
//   node tools/sheet.mjs dinos meer -> nur diese
// Ergebnis: .preview/blatt-<kategorie>-linien.png und .preview/blatt-<kategorie>-farbe.png
import fs from 'node:fs';
import path from 'node:path';
import { parseSvg, variantInner, titleOf, renderPng, PICTURES_DIR, PREVIEW_DIR } from './svglib.mjs';
import { CATEGORIES } from './categories.mjs';

const want = process.argv.slice(2);
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
const cats = fs.readdirSync(PICTURES_DIR).filter((d) => fs.statSync(path.join(PICTURES_DIR, d)).isDirectory());
const COLS = 4;
const CELL = 400;
const LABEL = 44;

for (const cat of cats) {
  if (want.length && !want.includes(cat)) continue;
  const dir = path.join(PICTURES_DIR, cat);
  const order = (CATEGORIES.find((c) => c.id === cat) || { pics: [] }).pics;
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
  names.sort((a, b) => ((order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)) || a.localeCompare(b));
  if (!names.length) continue;
  const rows = Math.ceil(names.length / COLS);
  for (const mode of ['line', 'color']) {
    let cells = '';
    names.forEach((name, i) => {
      const x = (i % COLS) * CELL;
      const y = Math.floor(i / COLS) * (CELL + LABEL);
      const { svg } = parseSvg(fs.readFileSync(path.join(dir, `${name}.svg`), 'utf8'));
      if (!svg) return;
      const bg = mode === 'color' ? svg.attrs['data-bg'] || '#e3f2fd' : '#fff';
      variantInner._state = { i: 0 };
      const inner = variantInner(svg, mode);
      variantInner._state = null;
      cells += `<rect x="${x + 4}" y="${y + 4}" width="${CELL - 8}" height="${CELL - 8}" fill="${bg}"/>`;
      cells += `<svg x="${x + 4}" y="${y + 4}" width="${CELL - 8}" height="${CELL - 8}" viewBox="0 0 800 800">${inner}</svg>`;
      cells += `<text x="${x + CELL / 2}" y="${y + CELL + 28}" font-family="Arial" font-size="24" text-anchor="middle" fill="#111">${i + 1}. ${name} – ${titleOf(svg).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    });
    const W = COLS * CELL;
    const H = rows * (CELL + LABEL);
    const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#c9d1d8"/>${cells}</svg>`;
    const out = path.join(PREVIEW_DIR, `blatt-${cat}-${mode === 'line' ? 'linien' : 'farbe'}.png`);
    fs.writeFileSync(out, renderPng(sheet, W).asPng());
    console.log(out.replace(/\\/g, '/'));
  }
}
