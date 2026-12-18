/* Ausmalen für Amanda, Adam, David und das Baby — App-Logik (ohne Abhängigkeiten) */
(() => {
  'use strict';

  const DATA = window.AUSMALEN || { cats: [], pics: [] };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const PIC = Object.fromEntries(DATA.pics.map((p) => [p.id, p]));
  const CANVAS = 1000; // interne Auflösung der Stift-Ebene

  // ---------------------------------------------------------------- Farben
  const COLORS = [
    { k: '#e53935', n: 'Rot' }, { k: '#fb8c00', n: 'Orange' }, { k: '#fdd835', n: 'Gelb' },
    { k: '#8bd450', n: 'Hellgrün' }, { k: '#2e9e4f', n: 'Grün' }, { k: '#1fc8c8', n: 'Türkis' },
    { k: '#6ec6ff', n: 'Hellblau' }, { k: '#1e63e9', n: 'Blau' }, { k: '#2a3a9e', n: 'Dunkelblau' },
    { k: '#8e44d9', n: 'Lila' }, { k: '#f0429c', n: 'Pink' }, { k: '#ffb3d1', n: 'Rosa' },
    { k: '#f7cfa6', n: 'Beige' }, { k: '#c98b4b', n: 'Hellbraun' }, { k: '#8d5a3b', n: 'Braun' },
    { k: '#9aa3ad', n: 'Grau' }, { k: '#444444', n: 'Schwarz' }, { k: '#ffffff', n: 'Weiß' },
  ];
  const PATTERNS = [
    { k: 'p:regenbogen', n: 'Regenbogen', ink: 'rainbow' },
    { k: 'p:punkte', n: 'Punkte', ink: '#ff5d8f' },
    { k: 'p:streifen', n: 'Streifen', ink: '#3fa9ff' },
    { k: 'p:sterne', n: 'Sterne', ink: '#2c3aa8' },
    { k: 'p:herzen', n: 'Herzen', ink: '#ff3b7f' },
    { k: 'p:konfetti', n: 'Konfetti', ink: '#a65cff' },
  ];
  const PAINTS = [...COLORS, ...PATTERNS];
  const RAINBOW = ['#ff4d4d', '#ff9f1c', '#ffe14d', '#4cd964', '#3fa9ff', '#a65cff'];
  const paintOf = (k) => (!k ? '#fff' : k[0] === 'p' ? `url(#pat-${k.slice(2)})` : k);
  const inkOf = (k) => {
    if (k && k[0] === 'p') return (PATTERNS.find((p) => p.k === k) || {}).ink || '#e53935';
    return k || '#e53935';
  };
  const TOOL_NAMES = { fill: 'Ausmalen', magic: 'Zauberstab', crayon: 'Stift', eraser: 'Radierer' };
  const PRAISE = ['Super!', 'Toll gemacht!', 'Wunderschön!', 'Bravo!', 'Das hast du toll gemacht!'];

  // ------------------------------------------------------------ Einstellungen
  const settings = { sound: true, speech: true };
  try {
    Object.assign(settings, JSON.parse(localStorage.getItem('ausmalen.settings') || '{}'));
  } catch (e) { /* ohne Speicher weiter */ }
  const saveSettings = () => {
    try { localStorage.setItem('ausmalen.settings', JSON.stringify(settings)); } catch (e) { /* egal */ }
  };

  // -------------------------------------------------------------------- Töne
  const snd = (() => {
    let ctx = null;
    const ac = () => {
      if (!settings.sound) return null;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { ctx = new C(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    };
    const tone = (f, at, dur, type = 'sine', vol = 0.2, f2 = 0) => {
      const c = ac();
      if (!c) return;
      const o = c.createOscillator();
      const g = c.createGain();
      const t = c.currentTime + at;
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g);
      g.connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    };
    const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    let last = 0;
    const limited = (fn) => () => {
      const now = performance.now();
      if (now - last < 45) return;
      last = now;
      fn();
    };
    return {
      unlock: () => { ac(); },
      pop: limited(() => { const f = PENTA[(Math.random() * PENTA.length) | 0]; tone(f, 0, 0.17, 'triangle', 0.24, f * 1.5); }),
      magic: limited(() => { [0, 1, 2, 3].forEach((i) => tone(1046.5 * Math.pow(1.26, i), i * 0.045, 0.2, 'sine', 0.13)); }),
      erase: limited(() => tone(420, 0, 0.16, 'sine', 0.16, 210)),
      tick: () => tone(880, 0, 0.07, 'sine', 0.13),
      tap: () => tone(660, 0, 0.09, 'triangle', 0.16, 780),
      undo: () => tone(520, 0, 0.14, 'triangle', 0.18, 340),
      clear: () => tone(720, 0, 0.38, 'triangle', 0.16, 160),
      nope: () => tone(200, 0, 0.12, 'sine', 0.12),
      fanfare: () => { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.22)); },
    };
  })();

  // ----------------------------------------------------------------- Vorlesen
  function speak(text) {
    if (!settings.speech || !('speechSynthesis' in window)) return;
    try {
      const voices = speechSynthesis.getVoices();
      const de = voices.find((v) => /^de([-_]|$)/i.test(v.lang));
      if (voices.length && !de) return; // keine deutsche Stimme: lieber still
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'de-DE';
      if (de) u.voice = de;
      u.rate = 0.9;
      u.pitch = 1.15;
      speechSynthesis.speak(u);
    } catch (e) { /* egal */ }
  }

  // ------------------------------------------------------------- Glitzer/Konfetti
  const fx = (() => {
    const cv = $('#fx');
    const ctx = cv.getContext('2d');
    let parts = [];
    let raf = 0;
    let lastT = 0;
    let dpr = 1;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(innerWidth * dpr);
      cv.height = Math.round(innerHeight * dpr);
    };
    const star = (r) => {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 ? r * 0.45 : r;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    };
    const frame = (t) => {
      const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
      lastT = t;
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts = parts.filter((p) => t - p.t0 < p.life);
      for (const p of parts) {
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        const age = (t - p.t0) / p.life;
        ctx.save();
        ctx.globalAlpha = age > 0.7 ? Math.max(0, (1 - age) / 0.3) : 1;
        ctx.translate(p.x * dpr, p.y * dpr);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        const s = p.s * dpr;
        if (p.shape === 0) star(s);
        else if (p.shape === 1) { ctx.beginPath(); ctx.arc(0, 0, s * 0.6, 0, 7); ctx.fill(); } else ctx.fillRect(-s * 0.6, -s * 0.35, s * 1.2, s * 0.7);
        ctx.restore();
      }
      if (parts.length) raf = requestAnimationFrame(frame);
      else { raf = 0; ctx.clearRect(0, 0, cv.width, cv.height); }
    };
    const kick = () => {
      if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
    };
    const rnd = (a, b) => a + Math.random() * (b - a);
    size();
    addEventListener('resize', size);
    return {
      burst(x, y, colors, n = 7) {
        if (parts.length > 400) return;
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          const a = rnd(0, Math.PI * 2);
          const v = rnd(70, 240);
          parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 380, rot: rnd(0, 6), vr: rnd(-8, 8), s: rnd(5, 10), c: colors[(Math.random() * colors.length) | 0], shape: (Math.random() * 2) | 0, t0, life: rnd(450, 800) });
        }
        kick();
      },
      confetti() {
        const t0 = performance.now();
        for (let i = 0; i < 170; i++) {
          parts.push({ x: rnd(0, innerWidth), y: rnd(-innerHeight * 0.5, -10), vx: rnd(-60, 60), vy: rnd(120, 360), g: 160, rot: rnd(0, 6), vr: rnd(-9, 9), s: rnd(7, 14), c: RAINBOW[(Math.random() * RAINBOW.length) | 0], shape: (Math.random() * 3) | 0, t0, life: rnd(2200, 3600) });
        }
        kick();
      },
    };
  })();

  // ---------------------------------------------------------------- Speicher
  const store = (() => {
    let db = null;
    const mem = new Map();
    const open = () => new Promise((res) => {
      try {
        const r = indexedDB.open('ausmalen', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('pics'); };
        r.onsuccess = () => { db = r.result; res(); };
        r.onerror = () => res();
        r.onblocked = () => res();
      } catch (e) { res(); }
    });
    const tx = (fn) => {
      if (!db) return;
      try { fn(db.transaction('pics', 'readwrite').objectStore('pics')); } catch (e) { /* egal */ }
    };
    return {
      async loadAll() {
        await open();
        if (!db) return;
        await new Promise((res) => {
          try {
            const req = db.transaction('pics').objectStore('pics').openCursor();
            req.onsuccess = () => {
              const c = req.result;
              if (c) { mem.set(c.key, c.value); c.continue(); } else res();
            };
            req.onerror = () => res();
          } catch (e) { res(); }
        });
      },
      get: (id) => mem.get(id) || null,
      put(id, val) { mem.set(id, val); tx((s) => s.put(val, id)); },
      del(id) { mem.delete(id); tx((s) => s.delete(id)); },
      clear() { mem.clear(); tx((s) => s.clear()); },
      all: () => mem,
    };
  })();

  // ------------------------------------------------------------- Bild aufbauen
  /** Baut den Ebenen-Stapel: Farbflächen, (Stift), (Linien). live = zum Malen mit Canvas. */
  function buildStack(pic, st, live) {
    const root = document.createElement('div');
    root.className = 'stack';
    root.innerHTML = `<svg class="l-fill" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg"><rect data-i="bg" x="0" y="0" width="800" height="800" fill="#fff"/>${pic.svg}</svg>`;
    const fsvg = root.firstElementChild;
    const els = {};
    $$('[data-i]', fsvg).forEach((el) => { els[el.dataset.i] = el; });
    if (st && st.f) {
      for (const [i, k] of Object.entries(st.f)) if (els[i]) els[i].setAttribute('fill', paintOf(k));
    }
    let canvas = null;
    if (live || (st && st.b)) {
      if (live) {
        canvas = document.createElement('canvas');
        canvas.width = canvas.height = CANVAS;
        canvas.className = 'l-brush';
        root.appendChild(canvas);
      } else {
        const img = new Image();
        img.className = 'l-brush';
        img.alt = '';
        img.src = st.b;
        root.appendChild(img);
      }
      const holder = document.createElement('div');
      holder.innerHTML = `<svg class="l-line" viewBox="0 0 800 800" xmlns="http://www.w3.org/2000/svg">${pic.svg}</svg>`;
      // Linien-Ebene: dasselbe Bild mit weißen Flächen, per "multiply" darübergelegt –
      // Weiß wird dadurch unsichtbar, die Linien bleiben über den Stiftstrichen sichtbar.
      const lsvg = holder.firstElementChild;
      $$('[data-i]', lsvg).forEach((el) => el.removeAttribute('data-i'));
      root.appendChild(lsvg);
    }
    return { root, fsvg, els, canvas };
  }

  // ---------------------------------------------------------------- Navigation
  let current = { s: 'boot' };
  const scrollMem = {};

  function nav(state) {
    history.pushState(state, '');
    render(state);
  }
  function goBack() {
    snd.tap();
    if (history.state && history.state.s !== 'home' && history.length > 1) history.back();
    else { history.replaceState({ s: 'home' }, ''); render({ s: 'home' }); }
  }
  function render(state) {
    if (current.s === 'paint') leavePaint();
    if (current.s === 'cat') scrollMem[current.cat] = $('#picGrid').scrollTop;
    if (state.s === 'paint' && !PIC[state.pic]) state = { s: 'home' };
    current = state;
    $('#home').hidden = state.s !== 'home';
    $('#cat').hidden = state.s !== 'cat';
    $('#paint').hidden = state.s !== 'paint';
    if (state.s === 'home') renderHome();
    else if (state.s === 'cat') renderCat(state.cat);
    else if (state.s === 'paint') enterPaint(state.pic);
  }
  addEventListener('popstate', (e) => render(e.state || { s: 'home' }));

  // ---------------------------------------------------------------- Startseite
  function renderHome() {
    const grid = $('#catGrid');
    const frag = document.createDocumentFragment();
    const card = (id, emoji, name, color, count) => {
      const b = document.createElement('button');
      b.className = 'cat-card';
      b.dataset.cat = id;
      b.style.setProperty('--c', color);
      b.setAttribute('aria-label', name);
      b.innerHTML = `<span class="cat-emoji">${emoji}</span><span class="cat-label">${name}</span>${count ? `<span class="cat-count">⭐ ${count}</span>` : ''}`;
      frag.appendChild(b);
    };
    for (const c of DATA.cats) {
      const pics = DATA.pics.filter((p) => p.cat === c.id);
      if (!pics.length) continue;
      const done = pics.filter((p) => (store.get(p.id) || {}).done).length;
      card(c.id, c.emoji, c.name, c.color, done);
    }
    card('_zufall', '🎲', 'Überraschung', '#ffffff', 0);
    if (store.all().size) card('_meine', '🎨', 'Meine Bilder', '#ffe9a8', 0);
    grid.replaceChildren(frag);
  }
  $('#catGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.cat-card');
    if (!b) return;
    snd.unlock();
    snd.tap();
    const id = b.dataset.cat;
    if (id === '_zufall') {
      const p = DATA.pics[(Math.random() * DATA.pics.length) | 0];
      if (p) nav({ s: 'paint', pic: p.id });
      return;
    }
    const c = DATA.cats.find((x) => x.id === id);
    speak(c ? c.name : 'Meine Bilder');
    nav({ s: 'cat', cat: id });
  });

  // ---------------------------------------------------------------- Bildauswahl
  function renderCat(catId) {
    let pics;
    if (catId === '_meine') {
      pics = DATA.pics.filter((p) => store.get(p.id)).sort((a, b) => (store.get(b.id).t || 0) - (store.get(a.id).t || 0));
      $('#catEmoji').textContent = '🎨';
      $('#catName').textContent = 'Meine Bilder';
    } else {
      const c = DATA.cats.find((x) => x.id === catId) || { emoji: '', name: '' };
      pics = DATA.pics.filter((p) => p.cat === catId);
      $('#catEmoji').textContent = c.emoji;
      $('#catName').textContent = c.name;
    }
    const grid = $('#picGrid');
    const frag = document.createDocumentFragment();
    for (const p of pics) {
      const st = store.get(p.id);
      const b = document.createElement('button');
      b.className = 'pic-card';
      b.dataset.pic = p.id;
      b.setAttribute('aria-label', p.name);
      b.appendChild(buildStack(p, st, false).root);
      const label = document.createElement('span');
      label.className = 'pic-label';
      label.textContent = p.name;
      b.appendChild(label);
      if (st && st.done) {
        const s = document.createElement('span');
        s.className = 'pic-star';
        s.textContent = '⭐';
        b.appendChild(s);
      }
      frag.appendChild(b);
    }
    if (!pics.length) {
      const d = document.createElement('div');
      d.className = 'empty';
      d.textContent = '🖍️';
      frag.appendChild(d);
    }
    grid.replaceChildren(frag);
    grid.scrollTop = scrollMem[catId] || 0;
  }
  $('#picGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.pic-card');
    if (!b) return;
    snd.unlock();
    snd.tap();
    nav({ s: 'paint', pic: b.dataset.pic });
  });
  $$('[data-act="back"]').forEach((b) => b.addEventListener('click', goBack));

  // -------------------------------------------------------------------- Malen
  const S = { pic: null, st: null, els: null, canvas: null, ctx: null, tool: 'fill', color: COLORS[0].k, undo: [], dirty: false, brushDirty: false, hue: 0 };
  const sheet = $('#sheet');
  let saveTimer = 0;

  function enterPaint(picId) {
    const pic = PIC[picId];
    const saved = store.get(picId);
    S.pic = pic;
    S.st = saved ? { f: { ...saved.f }, b: saved.b || null, done: !!saved.done, t: saved.t || 0 } : { f: {}, b: null, done: false, t: 0 };
    S.st.ink = !!S.st.b;
    const stack = buildStack(pic, S.st, true);
    S.els = stack.els;
    S.canvas = stack.canvas;
    S.ctx = stack.canvas.getContext('2d');
    S.undo = [];
    S.dirty = false;
    S.brushDirty = false;
    sheet.replaceChildren(stack.root);
    if (S.st.b) {
      const img = new Image();
      const forPic = pic.id;
      img.onload = () => { if (S.pic && S.pic.id === forPic) S.ctx.drawImage(img, 0, 0, CANVAS, CANVAS); };
      img.src = S.st.b;
    }
    $('#picName').textContent = pic.name;
    layout();
    speak(pic.name);
  }

  function leavePaint() {
    persist();
    S.pic = null;
    S.undo = [];
    sheet.replaceChildren();
  }

  function persist() {
    clearTimeout(saveTimer);
    if (!S.pic || !S.dirty) return;
    const st = S.st;
    if (S.brushDirty) {
      try { st.b = st.ink ? S.canvas.toDataURL('image/png') : null; } catch (e) { st.b = null; }
      S.brushDirty = false;
    }
    S.dirty = false;
    if (!Object.keys(st.f).length && !st.b && !st.done) { store.del(S.pic.id); return; }
    store.put(S.pic.id, { f: { ...st.f }, b: st.b, done: st.done, t: Date.now() });
  }
  function touchState() {
    S.dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 700);
  }
  addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
  addEventListener('pagehide', persist);

  function setRegion(i, key) {
    const el = S.els[i];
    if (!el) return;
    if (key) S.st.f[i] = key;
    else delete S.st.f[i];
    el.setAttribute('fill', paintOf(key));
  }

  function suggested(i) {
    if (i === 'bg') return S.pic.bg || '#dff3ff';
    return S.els[i].getAttribute('data-c') || '#ffd21f';
  }

  // --- Gesten auf dem Blatt
  let gesture = null;

  function canvasPoint(e) {
    const r = sheet.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * CANVAS, y: ((e.clientY - r.top) / r.height) * CANVAS };
  }
  function regionAt(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || !sheet.contains(el) || !el.closest) return null;
    const reg = el.closest('[data-i]');
    return reg ? reg.dataset.i : null;
  }
  function inkAt(p) {
    if (!S.st.ink) return false;
    try {
      const d = S.ctx.getImageData(Math.max(0, Math.round(p.x) - 6), Math.max(0, Math.round(p.y) - 6), 13, 13).data;
      for (let k = 3; k < d.length; k += 4) if (d[k] > 24) return true;
    } catch (e) { /* egal */ }
    return false;
  }
  function snapshot() {
    const c = document.createElement('canvas');
    c.width = c.height = CANVAS;
    c.getContext('2d').drawImage(S.canvas, 0, 0);
    return c;
  }
  function changeRegion(i, key, e) {
    const prev = S.st.f[i] || null;
    if (prev === key) return false;
    if (!gesture.changes.has(i)) gesture.changes.set(i, prev);
    setRegion(i, key);
    const el = S.els[i];
    if (el.animate) el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    if (e) {
      const cols = !key ? ['#ffffff', '#cfd6dc'] : key[0] === 'p' ? RAINBOW : [key, '#ffffff', '#ffd21f'];
      fx.burst(e.clientX, e.clientY, cols, key ? 7 : 3);
    }
    return true;
  }
  function strokeTo(p) {
    const g = gesture;
    const ctx = S.ctx;
    if (!g.drew) {
      g.snap = snapshot();
      g.drew = true;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (S.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 90;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      const ink = inkOf(S.color);
      if (ink === 'rainbow') {
        S.hue = (S.hue + 5) % 360;
        ctx.strokeStyle = `hsl(${S.hue} 92% 56%)`;
      } else ctx.strokeStyle = ink;
      ctx.lineWidth = 46;
      S.st.ink = true;
    }
    ctx.beginPath();
    ctx.moveTo(g.last.x, g.last.y);
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    g.last = p;
    S.brushDirty = true;
  }
  function handlePoint(e) {
    const tool = S.tool;
    if (tool === 'crayon') {
      strokeTo(canvasPoint(e));
      return;
    }
    const i = regionAt(e);
    if (tool === 'eraser') {
      // Der Radierer nimmt immer das Oberste weg: liegt unter dem Finger ein Stiftstrich,
      // wird nur der Strich radiert – sonst wird die Fläche wieder weiß.
      const p = canvasPoint(e);
      if (gesture.mode === undefined) gesture.mode = inkAt(p) ? 'ink' : 'area';
      if (gesture.mode === 'ink') {
        if (!gesture.drew) snd.erase();
        strokeTo(p);
      } else if (i !== null && changeRegion(i, null, e)) snd.erase();
      return;
    }
    if (i === null) return;
    if (tool === 'magic') {
      if (changeRegion(i, suggested(i), e)) snd.magic();
    } else if (changeRegion(i, S.color, e)) snd.pop();
  }

  sheet.addEventListener('pointerdown', (e) => {
    if (gesture || !S.pic) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    snd.unlock();
    try { sheet.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
    gesture = { id: e.pointerId, changes: new Map(), drew: false, snap: null, last: canvasPoint(e) };
    handlePoint(e);
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (evs && evs.length && S.tool === 'crayon') evs.forEach(handlePoint);
    else handlePoint(e);
  });
  const endGesture = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    const ch = Array.from(g.changes);
    if (ch.length || g.drew) {
      pushUndo({ ch, snap: g.drew ? g.snap : null });
      touchState();
      if (ch.length) checkDone();
    }
  };
  sheet.addEventListener('pointerup', endGesture);
  sheet.addEventListener('pointercancel', endGesture);
  sheet.addEventListener('lostpointercapture', endGesture);

  function pushUndo(entry) {
    S.undo.push(entry);
    if (S.undo.length > 40) S.undo.shift();
    // Stift-Schnappschüsse sind groß: nur die letzten 6 behalten
    let snaps = 0;
    for (let k = S.undo.length - 1; k >= 0; k--) {
      if (S.undo[k].snap && ++snaps > 6) { S.undo = S.undo.slice(k + 1); break; }
    }
  }

  function undo() {
    const u = S.undo.pop();
    if (!u) { snd.nope(); wiggle($('#btnUndo')); return; }
    snd.undo();
    for (const [i, prev] of u.ch) setRegion(i, prev);
    if (u.snap) {
      S.ctx.clearRect(0, 0, CANVAS, CANVAS);
      S.ctx.drawImage(u.snap, 0, 0);
      S.st.ink = u.ink !== undefined ? u.ink : true;
      S.brushDirty = true;
    }
    touchState();
  }

  function clearAll() {
    const ch = Object.keys(S.st.f).map((i) => [i, S.st.f[i]]);
    if (!ch.length && !S.st.ink) { snd.nope(); wiggle($('#btnClear')); return; }
    snd.clear();
    const entry = { ch, snap: null };
    if (S.st.ink) {
      entry.snap = snapshot();
      entry.ink = true;
      S.ctx.clearRect(0, 0, CANVAS, CANVAS);
      S.st.ink = false;
      S.brushDirty = true;
    }
    for (const [i] of ch) setRegion(i, null);
    pushUndo(entry);
    touchState();
  }

  function checkDone() {
    if (S.st.done) return;
    for (let i = 0; i < S.pic.n; i++) if (!S.st.f[i]) return;
    S.st.done = true;
    touchState();
    setTimeout(() => {
      fx.confetti();
      snd.fanfare();
      setTimeout(() => speak(PRAISE[(Math.random() * PRAISE.length) | 0]), 500);
    }, 250);
  }

  function wiggle(el) {
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  $('#btnUndo').addEventListener('click', undo);
  $('#btnClear').addEventListener('click', clearAll);

  // --- Werkzeuge und Farben
  function setTool(t, quiet) {
    S.tool = t;
    $$('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    if (!quiet) { snd.tick(); speak(TOOL_NAMES[t]); }
  }
  $('#tools').addEventListener('click', (e) => {
    const b = e.target.closest('.tool');
    if (!b) return;
    snd.unlock();
    setTool(b.dataset.tool);
  });

  function setColor(k, quiet) {
    S.color = k;
    $$('.swatch').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    const ink = inkOf(k);
    document.documentElement.style.setProperty('--ink', ink === 'rainbow' ? '#ff4d4d' : ink);
    if (S.tool === 'magic' || S.tool === 'eraser') setTool('fill', true);
    if (!quiet) {
      snd.tick();
      const p = PAINTS.find((x) => x.k === k);
      if (p) speak(p.n);
    }
  }
  function buildPalette() {
    const pal = $('#palette');
    const frag = document.createDocumentFragment();
    for (const p of PAINTS) {
      const b = document.createElement('button');
      b.className = 'swatch' + (p.k === '#ffffff' ? ' white' : '');
      b.dataset.k = p.k;
      b.setAttribute('aria-label', p.n);
      if (p.k[0] === 'p') b.innerHTML = `<svg viewBox="0 0 120 120"><rect width="120" height="120" fill="${paintOf(p.k)}"/></svg>`;
      else b.style.setProperty('--c', p.k);
      frag.appendChild(b);
    }
    pal.replaceChildren(frag);
    pal.addEventListener('click', (e) => {
      const b = e.target.closest('.swatch');
      if (!b) return;
      snd.unlock();
      setColor(b.dataset.k);
    });
  }

  // --- Layout: Bild so groß wie möglich, Farben fingerfreundlich
  function layout() {
    const paint = $('#paint');
    if (paint.hidden) return;
    // tatsächlich verfügbare Fläche: sichtbarer Bereich minus Ränder für Kamera-Aussparung/Gestenleiste
    const cs = getComputedStyle(paint);
    const px = (v) => parseFloat(v) || 0;
    const vv = window.visualViewport;
    const vw = Math.min(innerWidth, paint.clientWidth || innerWidth, vv ? vv.width : innerWidth);
    const vh = Math.min(innerHeight, paint.clientHeight || innerHeight, vv ? vv.height : innerHeight);
    const W = Math.floor(vw - px(cs.paddingLeft) - px(cs.paddingRight));
    const H = Math.floor(vh - px(cs.paddingTop) - px(cs.paddingBottom)) - 6;
    const land = W > H * 1.15;
    const gap = 8;
    const pad = 10;
    const big = Math.min(W, H) >= 600; // Tablet
    const btn = big ? 68 : Math.min(W, H) < 340 ? 46 : 54;
    const tool = btn * 1.14;
    const cap = big ? 92 : 68;
    // Jede Aufteilung bewerten: großes Bild (60 %) und große Farbknöpfe (40 %).
    // Farbknöpfe unter 30 px sind für Kinderfinger zu klein und kommen nur in Frage, wenn nichts anderes passt.
    let best = null;
    const consider = (cols, sw, size, full) => {
      let score = Math.min(1, Math.max(0, size) / full) * 0.6 + Math.min(1, sw / 52) * 0.4;
      if (sw < 30) score -= 1;
      if (size < full * 0.5) score -= 0.5;
      if (!best || score > best.score + 0.001) best = { cols, sw, size, score };
    };
    if (!land) {
      const fixed = btn + 14 + tool + 16; // Leiste oben + Werkzeuge
      for (const cols of [6, 8, 12]) {
        const rows = 24 / cols;
        const sw = Math.min(cap, Math.floor((W - 2 * pad - (cols - 1) * gap) / cols));
        const palH = rows * sw + (rows - 1) * gap + 20;
        consider(cols, sw, Math.min(W - 16, H - fixed - palH - 16), W - 16);
      }
    } else {
      const bars = 2 * tool + 10 + 16;
      for (const cols of [4, 3, 6]) {
        const rows = 24 / cols;
        const sw = Math.min(cap, Math.floor((H - 2 * pad - (rows - 1) * gap) / rows));
        const palW = cols * sw + (cols - 1) * gap + 16;
        consider(cols, sw, Math.min(H - 16, W - bars - palW - 16), H - 16);
      }
    }
    paint.classList.toggle('land', land);
    const rs = document.documentElement.style;
    rs.setProperty('--btn', btn + 'px');
    rs.setProperty('--cols', best.cols);
    rs.setProperty('--sw', Math.max(20, best.sw) + 'px');
    let size = Math.max(120, Math.floor(best.size));
    sheet.style.width = size + 'px';
    sheet.style.height = size + 'px';
    // Nachprüfen: ragt noch etwas über den sichtbaren Bereich hinaus, wird das Bild entsprechend kleiner.
    const box = paint.getBoundingClientRect();
    const limitB = Math.min(box.bottom, vh) - px(cs.paddingBottom);
    const limitR = Math.min(box.right, vw) - px(cs.paddingRight);
    let over = 0;
    for (const el of [$('#palette'), $('#tools'), $('#stage')]) {
      const r = el.getBoundingClientRect();
      over = Math.max(over, r.bottom - limitB, r.right - limitR);
    }
    const st = $('#stage').getBoundingClientRect();
    over = Math.max(over, size - (st.height - 8), size - (st.width - 8)); // Bild muss ganz in seinen Platz passen
    if (over > 0.5) {
      size = Math.max(120, Math.floor(size - over - 2));
      sheet.style.width = size + 'px';
      sheet.style.height = size + 'px';
    }
  }
  addEventListener('resize', layout);
  addEventListener('orientationchange', () => setTimeout(layout, 200));
  if (window.visualViewport) visualViewport.addEventListener('resize', layout);
  // Die Seite selbst darf nie verrutschen: sonst passen auf manchen Handys
  // (v. a. iPhone im Startbildschirm-Modus) Tipp-Punkt und Anzeige nicht mehr zusammen.
  const pinPage = () => {
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
  };
  addEventListener('scroll', pinPage, { passive: true });
  if (window.visualViewport) visualViewport.addEventListener('scroll', pinPage);
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) { e.preventDefault(); return; } // kein Zoomen mit zwei Fingern
    if (!e.target.closest('.cat-grid, .pic-grid, .modal-card')) e.preventDefault(); // kein Gummiband-Scrollen der Seite
  }, { passive: false });

  // --- Bild als PNG speichern / teilen (für Eltern, gedrückt halten)
  function svgToImage(svgEl, withDefs) {
    const clone = svgEl.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', '1600');
    clone.setAttribute('height', '1600');
    if (withDefs) clone.insertBefore($('#defs defs').cloneNode(true), clone.firstChild);
    const xml = new XMLSerializer().serializeToString(clone);
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }
  async function exportPng() {
    if (!S.pic) return;
    const name = `ausmalen-${S.pic.id.replace('/', '-')}.png`;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1600;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 1600, 1600);
      x.drawImage(await svgToImage($('.l-fill', sheet), true), 0, 0, 1600, 1600);
      x.drawImage(S.canvas, 0, 0, 1600, 1600);
      x.globalCompositeOperation = 'multiply';
      x.drawImage(await svgToImage($('.l-line', sheet), false), 0, 0, 1600, 1600);
      x.globalCompositeOperation = 'source-over';
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: S.pic.name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Bild gespeichert');
    } catch (e) {
      toast('Speichern hat nicht geklappt');
    }
  }

  // ------------------------------------------------------------ Hilfsfunktionen
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  /** Knopf, der gedrückt gehalten werden muss (damit Kinder ihn nicht versehentlich auslösen). */
  function holdButton(btn, ms, onHold) {
    let timer = 0;
    const stop = (short) => {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      btn.classList.remove('holding');
      if (short) { wiggle(btn); toast('Gedrückt halten'); }
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.style.setProperty('--hold', ms + 'ms');
      btn.classList.add('holding');
      timer = setTimeout(() => { timer = 0; btn.classList.remove('holding'); onHold(); }, ms);
    });
    btn.addEventListener('pointerup', () => stop(true));
    btn.addEventListener('pointerleave', () => stop(false));
    btn.addEventListener('pointercancel', () => stop(false));
  }

  // ---------------------------------------------------------------- Elternbereich
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvt = e;
    $('#btnInstall').hidden = false;
  });
  function openParent() {
    $('#setSound').checked = settings.sound;
    $('#setSpeech').checked = settings.speech;
    $('#aboutLine').textContent = `${DATA.pics.length} Ausmalbilder in ${DATA.cats.length} Kategorien · Version ${DATA.v || ''}`;
    $('#parent').hidden = false;
  }
  holdButton($('#btnParent'), 900, openParent);
  $('#btnParentClose').addEventListener('click', () => { $('#parent').hidden = true; });
  $('#setSound').addEventListener('change', (e) => { settings.sound = e.target.checked; saveSettings(); });
  $('#setSpeech').addEventListener('change', (e) => {
    settings.speech = e.target.checked;
    saveSettings();
    if (!settings.speech && 'speechSynthesis' in window) speechSynthesis.cancel();
  });
  $('#btnInstall').addEventListener('click', async () => {
    if (!installEvt) return;
    installEvt.prompt();
    try { await installEvt.userChoice; } catch (e) { /* egal */ }
    installEvt = null;
    $('#btnInstall').hidden = true;
  });
  holdButton($('#btnReset'), 1500, () => {
    store.clear();
    toast('Alle Bilder sind wieder leer');
    $('#parent').hidden = true;
    renderHome();
  });
  holdButton($('#btnSave'), 800, exportPng);

  // ---------------------------------------------------------------- Allgemeines
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('dragstart', (e) => e.preventDefault());
  addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // Offline-Cache; beim Entwickeln auf localhost nur mit ?sw=1 (sonst sieht man Änderungen nicht)
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && (!isLocal || /[?&]sw=1/.test(location.search))) {
    addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  if ('speechSynthesis' in window) {
    try { speechSynthesis.getVoices(); } catch (e) { /* egal */ }
  }

  // ---------------------------------------------------------------------- Start
  buildPalette();
  setColor(COLORS[0].k, true);
  setTool('fill', true);
  layout();
  store.loadAll().then(() => {
    const st = history.state && history.state.s ? history.state : { s: 'home' };
    if (!history.state) history.replaceState(st, '');
    render(st);
  });
})();
