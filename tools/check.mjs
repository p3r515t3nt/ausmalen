// Prüft Ausmalbilder und rendert eine Vorschau (links Linien, rechts Vorschlagsfarben).
//   node tools/check.mjs pictures/dinos/t-rex.svg [weitere Dateien oder Ordner]
// Vorschau landet in .preview/<kategorie>__<name>.png
import fs from 'node:fs';
import path from 'node:path';
import { checkFile, previewSvg, renderPng, listPictureFiles, PREVIEW_DIR, ROOT } from './svglib.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const quiet = process.argv.includes('--quiet');
const noPreview = process.argv.includes('--no-preview');
fs.mkdirSync(PREVIEW_DIR, { recursive: true });

let bad = 0;
let warn = 0;
const files = listPictureFiles(args);
for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const cat = path.basename(path.dirname(file));
  const name = path.basename(file, '.svg');
  let res;
  try {
    res = checkFile(file);
  } catch (e) {
    res = { svg: null, errors: [`Unerwarteter Fehler: ${e.message}`], warnings: [], info: {} };
  }
  let previewPath = '';
  if (res.svg && !noPreview) {
    try {
      const png = renderPng(previewSvg(res.svg), 1660).asPng();
      previewPath = path.join(PREVIEW_DIR, `${cat}__${name}.png`);
      fs.writeFileSync(previewPath, png);
    } catch (e) {
      res.errors.push(`Vorschau konnte nicht gerendert werden: ${e.message}`);
    }
  }
  const status = res.errors.length ? 'FEHLER' : res.warnings.length ? 'OK (mit Hinweisen)' : 'OK';
  if (res.errors.length) bad++;
  if (res.warnings.length) warn++;
  if (quiet && !res.errors.length) continue;
  console.log(`\n${status}  ${rel}  „${res.info.title || '?'}“  Flächen: ${res.info.regions ?? '?'}`);
  for (const e of res.errors) console.log(`   FEHLER:  ${e}`);
  for (const w of res.warnings) console.log(`   Hinweis: ${w}`);
  if (previewPath) console.log(`   Vorschau: ${previewPath.replace(/\\/g, '/')}`);
}
console.log(`\n${files.length} Datei(en) geprüft: ${files.length - bad} ohne Fehler, ${bad} mit Fehlern, ${warn} mit Hinweisen.`);
process.exit(bad ? 1 : 0);
