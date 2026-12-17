// Gemeinsame Funktionen: Ausmalbild-SVG lesen, prüfen, in Varianten rendern.
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PICTURES_DIR = path.join(ROOT, 'pictures');
export const PREVIEW_DIR = path.join(ROOT, '.preview');

export const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
const CLOSED_SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon']);
const ALLOWED_TAGS = new Set(['svg', 'title', 'g', ...SHAPES]);
const ALLOWED_ATTRS = new Set([
  'xmlns', 'viewBox', 'data-bg', 'data-c',
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'points', 'x1', 'y1', 'x2', 'y2',
  'fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'fill-rule', 'transform',
]);
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const LINE_COLOR = '#2b2b2b';
const FIXED_FILLS = new Set(['none', '#fff', '#ffffff', LINE_COLOR]);

// Grenzwerte
export const LIMITS = {
  minRegions: 3,
  maxRegions: 18,
  minAreaError: 0.45, // % der Bildfläche, sichtbare Fläche einer Region
  minAreaWarn: 0.9,
  minExtent: 68, // % – das Motiv muss in Breite ODER Höhe mindestens so viel der Fläche einnehmen
  minStroke: 5,
};

export function parseSvg(src) {
  const errors = [];
  src = src.replace(/^﻿/, '');
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|(<)/g;
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  let m;
  while ((m = re.exec(src))) {
    if (m[1]) {
      const top = stack[stack.length - 1];
      if (top.tag !== m[1]) errors.push(`Schließendes </${m[1]}> passt nicht zum offenen <${top.tag}>`);
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      const attrs = {};
      const are = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let a;
      while ((a = are.exec(m[3]))) attrs[a[1]] = a[2] ?? a[3];
      const node = { tag: m[2], attrs, children: [] };
      stack[stack.length - 1].children.push(node);
      if (!m[4]) stack.push(node);
    } else if (m[5]) {
      if (m[5].trim()) stack[stack.length - 1].children.push({ text: m[5].trim() });
    } else if (m[6]) {
      errors.push(`Kaputtes Tag bei Zeichen ${m.index}: "${src.slice(m.index, m.index + 60).replace(/\s+/g, ' ')}…"`);
    }
  }
  if (stack.length !== 1) errors.push('Nicht alle Tags sind geschlossen');
  const svgs = root.children.filter((c) => c.tag === 'svg');
  if (svgs.length !== 1 || root.children.length !== 1) errors.push('Die Datei muss genau ein <svg>-Wurzelelement enthalten (sonst nichts)');
  return { svg: svgs[0] || null, errors };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function serialize(node, mapAttrs = null, state = { i: 0 }) {
  if (node.text !== undefined) return esc(node.text);
  let attrs = node.attrs;
  if (mapAttrs) attrs = mapAttrs(node, { ...attrs }, state) || attrs;
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
  if (!node.children.length) return `<${node.tag}${a}/>`;
  return `<${node.tag}${a}>${node.children.map((c) => serialize(c, mapAttrs, state)).join('')}</${node.tag}>`;
}

export function colorables(svg) {
  const out = [];
  (function walk(n) {
    if (n.text !== undefined) return;
    if (n.attrs['data-c'] !== undefined) out.push(n);
    n.children.forEach(walk);
  })(svg);
  return out;
}

export function titleOf(svg) {
  const t = svg.children.find((c) => c.tag === 'title');
  return t && t.children[0] && t.children[0].text ? t.children[0].text : '';
}

// ---- statische Prüfung -------------------------------------------------------
export function validateStatic(svg) {
  const errors = [];
  const warnings = [];
  if (!svg) return { errors: ['Kein <svg> gefunden'], warnings };
  if (svg.attrs.viewBox !== '0 0 800 800') errors.push('viewBox muss genau "0 0 800 800" sein');
  if (svg.attrs.xmlns !== 'http://www.w3.org/2000/svg') errors.push('xmlns="http://www.w3.org/2000/svg" fehlt am <svg>');
  if (svg.attrs['data-bg'] !== undefined && !HEX.test(svg.attrs['data-bg'])) errors.push('data-bg muss eine Hex-Farbe sein (#rrggbb)');
  if (!titleOf(svg)) errors.push('<title>Deutscher Name</title> fehlt');
  let regionNo = 0;
  (function walk(n, inh, depth) {
    if (n.text !== undefined) return;
    if (!ALLOWED_TAGS.has(n.tag)) { errors.push(`Nicht erlaubtes Element <${n.tag}>`); return; }
    if (n.tag === 'svg' && depth > 0) errors.push('Verschachteltes <svg> ist nicht erlaubt');
    for (const [k, v] of Object.entries(n.attrs)) {
      if (!ALLOWED_ATTRS.has(k)) errors.push(`Nicht erlaubtes Attribut ${k}="${v}" an <${n.tag}>`);
      if (/url\(|javascript:|&#/i.test(v)) errors.push(`Nicht erlaubter Wert in ${k} an <${n.tag}>`);
    }
    const cur = {
      fill: n.attrs.fill ?? inh.fill,
      stroke: n.attrs.stroke ?? inh.stroke,
      sw: n.attrs['stroke-width'] ?? inh.sw,
    };
    if (SHAPES.has(n.tag)) {
      const isRegion = n.attrs['data-c'] !== undefined;
      const label = isRegion ? `Region #${regionNo + 1} <${n.tag} data-c="${n.attrs['data-c']}">` : `<${n.tag}> (fest)`;
      if (isRegion) {
        regionNo++;
        if (!CLOSED_SHAPES.has(n.tag)) errors.push(`${label}: nur path/circle/ellipse/rect/polygon dürfen ausmalbar sein`);
        if (!HEX.test(n.attrs['data-c'])) errors.push(`${label}: data-c muss eine Hex-Farbe sein`);
        const f = (n.attrs.fill || '').toLowerCase();
        if (f !== '#fff' && f !== '#ffffff') errors.push(`${label}: ausmalbare Flächen brauchen fill="#fff" direkt am Element`);
        if (n.tag === 'path' && !/z\s*$/i.test(n.attrs.d || '')) errors.push(`${label}: der Pfad muss geschlossen sein (mit Z enden)`);
        if (n.tag === 'path' && ((n.attrs.d || '').match(/m/gi) || []).length > 1) warnings.push(`${label}: Pfad hat mehrere Teilpfade (M) – besser getrennte Elemente`);
        if (!cur.stroke || cur.stroke === 'none') errors.push(`${label}: braucht eine Umrisslinie (stroke)`);
      } else {
        const f = (cur.fill ?? '').toLowerCase();
        if (cur.fill === undefined) errors.push(`${label}: fill fehlt (würde schwarz gefüllt) – fill="none" setzen oder data-c ergänzen`);
        else if (!FIXED_FILLS.has(f)) errors.push(`${label}: feste Elemente dürfen nur fill="none", "#fff" oder "${LINE_COLOR}" haben (nicht "${cur.fill}"). Farbige Flächen müssen ausmalbar sein (fill="#fff" + data-c).`);
      }
      if (cur.stroke && cur.stroke !== 'none') {
        if (cur.stroke.toLowerCase() !== LINE_COLOR) errors.push(`${label}: Linienfarbe muss ${LINE_COLOR} sein (ist ${cur.stroke})`);
        const sw = parseFloat(cur.sw ?? '1');
        if (sw < LIMITS.minStroke) errors.push(`${label}: stroke-width ${sw} ist zu dünn (mindestens ${LIMITS.minStroke})`);
        if (sw > 14) warnings.push(`${label}: stroke-width ${sw} ist sehr dick`);
      }
      if (n.children.length) errors.push(`${label}: Formen dürfen keine Kind-Elemente haben`);
    } else if (n.attrs['data-c'] !== undefined) {
      errors.push(`data-c an <${n.tag}> ist nicht erlaubt (nur an Formen)`);
    }
    n.children.forEach((c) => walk(c, cur, depth + 1));
  })(svg, { fill: undefined, stroke: undefined, sw: undefined }, 0);
  if (regionNo < LIMITS.minRegions) errors.push(`Nur ${regionNo} ausmalbare Flächen – mindestens ${LIMITS.minRegions}`);
  if (regionNo > LIMITS.maxRegions) errors.push(`${regionNo} ausmalbare Flächen – höchstens ${LIMITS.maxRegions} (für kleine Kinder vereinfachen)`);
  return { errors, warnings, regions: regionNo };
}

// ---- Varianten ---------------------------------------------------------------
const idColor = (i) => {
  const r = 20 + (i % 6) * 40;
  const g = 20 + (Math.floor(i / 6) % 6) * 40;
  return [r, g, 200];
};
const hex2 = (n) => n.toString(16).padStart(2, '0');

/** mode: 'line' (weiß), 'color' (Vorschlagsfarben), 'id' (eindeutige Farben je Region, ohne Kantenglättung) */
export function variantInner(svg, mode) {
  return svg.children
    .filter((c) => c.tag !== 'title')
    .map((c) => serialize(c, (node, attrs, state) => {
      const isRegion = attrs['data-c'] !== undefined;
      if (mode === 'color' && isRegion) attrs.fill = attrs['data-c'];
      if (mode === 'id') {
        if (isRegion) {
          const [r, g, b] = idColor(state.i);
          attrs.fill = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
        } else if (attrs.fill && attrs.fill !== 'none') attrs.fill = '#000';
        if (attrs.stroke && attrs.stroke !== 'none') attrs.stroke = '#000';
      }
      if (isRegion) state.i++;
      delete attrs['data-c'];
      return attrs;
    }, variantInner._state || { i: 0 }))
    .join('');
}

export function variantSvg(svg, mode) {
  variantInner._state = { i: 0 };
  const inner = variantInner(svg, mode);
  variantInner._state = null;
  const extra = mode === 'id' ? ' shape-rendering="crispEdges"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"${extra}>${inner}</svg>`;
}

export function renderPng(svgString, width, background) {
  const r = new Resvg(svgString, {
    fitTo: { mode: 'width', value: width },
    background,
    font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
  });
  return r.render();
}

// ---- Messung am gerenderten Bild --------------------------------------------
export function measure(svg) {
  const errors = [];
  const warnings = [];
  const regs = colorables(svg);
  const W = 400;
  let img;
  try {
    img = renderPng(variantSvg(svg, 'id'), W);
  } catch (e) {
    return { errors: [`SVG lässt sich nicht rendern: ${e.message}`], warnings, areas: [] };
  }
  const px = img.pixels;
  const counts = new Array(regs.length).fill(0);
  const key = new Map();
  regs.forEach((_, i) => key.set(idColor(i).join(','), i));
  let minX = W, minY = W, maxX = -1, maxY = -1, covered = 0;
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      if (px[o + 3] < 128) continue;
      covered++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const i = key.get(`${px[o]},${px[o + 1]},${px[o + 2]}`);
      if (i !== undefined) counts[i]++;
    }
  }
  const total = W * W;
  const areas = counts.map((c) => (c / total) * 100);
  regs.forEach((n, i) => {
    const label = `Region #${i + 1} <${n.tag} data-c="${n.attrs['data-c']}">`;
    const a = areas[i];
    if (a < LIMITS.minAreaError) errors.push(`${label}: sichtbare Fläche nur ${a.toFixed(2)} % – zu klein oder verdeckt (mind. ${LIMITS.minAreaError} %, besser > ${LIMITS.minAreaWarn} %). Größer zeichnen, oder als festes Detail (fill="none") ohne data-c.`);
    else if (a < LIMITS.minAreaWarn) warnings.push(`${label}: sichtbare Fläche ${a.toFixed(2)} % ist klein für Kinderfinger`);
  });
  const extW = maxX < 0 ? 0 : ((maxX - minX + 1) / W) * 100;
  const extH = maxY < 0 ? 0 : ((maxY - minY + 1) / W) * 100;
  if (Math.max(extW, extH) < LIMITS.minExtent) errors.push(`Motiv ist zu klein: nimmt nur ${extW.toFixed(0)} % der Breite und ${extH.toFixed(0)} % der Höhe ein – größer zeichnen (ca. 80–95 %)`);
  if (Math.min(extW, extH) < 40) warnings.push(`Motiv ist sehr schmal (${extW.toFixed(0)} % × ${extH.toFixed(0)} %) – Platz besser nutzen`);
  const coverPct = (covered / total) * 100;
  if (coverPct < 22) warnings.push(`Nur ${coverPct.toFixed(0)} % der Fläche sind bemalt – Motiv größer/fülliger zeichnen`);
  return { errors, warnings, areas, extent: [extW, extH], cover: coverPct };
}

export function checkFile(file) {
  const src = fs.readFileSync(file, 'utf8');
  const { svg, errors: pe } = parseSvg(src);
  const errors = [...pe];
  const warnings = [];
  let info = {};
  if (svg) {
    const s = validateStatic(svg);
    errors.push(...s.errors);
    warnings.push(...s.warnings);
    info.regions = s.regions;
    info.title = titleOf(svg);
    const base = path.basename(file, '.svg');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(base)) errors.push(`Dateiname "${base}.svg" muss klein, ASCII und mit Bindestrichen sein`);
    if (!pe.length) {
      const m = measure(svg);
      errors.push(...m.errors);
      warnings.push(...m.warnings);
      info = { ...info, ...m };
    }
  }
  return { svg, errors, warnings, info };
}

/** Vorschau: links Linien (so sieht es das Kind zuerst), rechts mit Vorschlagsfarben. */
export function previewSvg(svg) {
  const bg = svg.attrs['data-bg'] || '#e3f2fd';
  variantInner._state = { i: 0 };
  const line = variantInner(svg, 'line');
  variantInner._state = { i: 0 };
  const col = variantInner(svg, 'color');
  variantInner._state = null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1660 840" width="1660" height="840">
<rect width="1660" height="840" fill="#9aa4ad"/>
<rect x="20" y="20" width="800" height="800" fill="#fff"/>
<svg x="20" y="20" width="800" height="800" viewBox="0 0 800 800">${line}</svg>
<rect x="840" y="20" width="800" height="800" fill="${bg}"/>
<svg x="840" y="20" width="800" height="800" viewBox="0 0 800 800">${col}</svg>
</svg>`;
}

export function listPictureFiles(args) {
  const files = [];
  const add = (p) => {
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      for (const f of fs.readdirSync(p).sort()) {
        const fp = path.join(p, f);
        if (fs.statSync(fp).isDirectory()) add(fp);
        else if (f.endsWith('.svg')) files.push(fp);
      }
    } else files.push(p);
  };
  (args.length ? args : [PICTURES_DIR]).forEach((a) => add(path.resolve(a)));
  return files;
}
