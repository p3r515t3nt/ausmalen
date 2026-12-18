/* Ausmalen für Amanda, Adam, David und das Baby — App-Logik (ohne Abhängigkeiten) */
(() => {
  'use strict';

  const DATA = window.AUSMALEN || { cats: [], pics: [] };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const PIC = Object.fromEntries(DATA.pics.map((p) => [p.id, p]));
  const CANVAS = 1000; // interne Auflösung der Stift-Ebene
  const MAP = 500; // Auflösung der Flächen-Karte (welches Pixel gehört zu welcher Fläche)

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
    { k: 'p:regenbogen', n: 'Regenbogen', ink: '#ff4d4d' },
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
      if (ctx && ctx.state === 'closed') ctx = null;
      if (!ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { ctx = new C(); } catch (e) { return null; }
      }
      // auch 'interrupted' (iPhone nach Anruf/Siri) wieder fortsetzen
      if (ctx.state !== 'running') { try { ctx.resume().catch(() => {}); } catch (e) { /* egal */ } }
      return ctx;
    };
    const tone = (f, at, dur, type = 'sine', vol = 0.2, f2 = 0) => {
      const c = ac();
      if (!c) return;
      try {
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
      } catch (e) { /* Ton ist nie wichtiger als Malen */ }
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
      resumeIfOpen: () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume().catch(() => {}); } catch (e) { /* egal */ } } },
      pop: limited(() => { const f = PENTA[(Math.random() * PENTA.length) | 0]; tone(f, 0, 0.17, 'triangle', 0.24, f * 1.5); }),
      magic: limited(() => { [0, 1, 2, 3].forEach((i) => tone(1046.5 * Math.pow(1.26, i), i * 0.045, 0.2, 'sine', 0.13)); }),
      erase: limited(() => tone(420, 0, 0.16, 'sine', 0.16, 210)),
      soft: limited(() => tone(990, 0, 0.09, 'sine', 0.1, 1180)),
      tick: () => tone(880, 0, 0.07, 'sine', 0.13),
      tap: () => tone(660, 0, 0.09, 'triangle', 0.16, 780),
      undo: () => tone(520, 0, 0.14, 'triangle', 0.18, 340),
      clear: () => tone(720, 0, 0.38, 'triangle', 0.16, 160),
      nope: () => tone(200, 0, 0.12, 'sine', 0.12),
      fanfare: () => { [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.22)); },
    };
  })();
  // Jede echte Berührung schaltet den Ton (wieder) frei – auch nach Anruf oder App-Wechsel
  document.addEventListener('pointerup', () => snd.unlock(), true);

  // ----------------------------------------------------------------- Vorlesen
  let lastSpeak = 0;
  function speak(text) {
    if (!settings.speech || !('speechSynthesis' in window)) return;
    try {
      const voices = speechSynthesis.getVoices();
      const de = voices.find((v) => /^de([-_]|$)/i.test(v.lang));
      if (voices.length && !de) return; // keine deutsche Stimme: lieber still
      const now = performance.now();
      if (speechSynthesis.speaking && now - lastSpeak < 250) return; // nicht bei jedem Dauertippen neu starten
      lastSpeak = now;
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
        if (parts.length > 300) return;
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
  // Gespeichert wird pro Bild: { f: {Fläche: Farbe}, b: Stift-Ebene (Blob oder alte Data-URL), done, t, h }
  const store = (() => {
    let db = null;
    let opening = null;
    const mem = new Map();
    const queue = [];
    const open = () => {
      if (opening) return opening;
      opening = new Promise((res) => {
        let finished = false;
        const done = () => { if (!finished) { finished = true; opening = null; res(); } };
        try {
          const r = indexedDB.open('ausmalen', 1);
          r.onupgradeneeded = () => { r.result.createObjectStore('pics'); };
          r.onsuccess = () => {
            db = r.result;
            db.onclose = () => { db = null; };
            db.onversionchange = () => { try { db.close(); } catch (e) { /* egal */ } db = null; };
            done();
          };
          r.onerror = done;
          r.onblocked = done;
        } catch (e) { done(); }
        setTimeout(done, 3000); // nie ewig auf die Datenbank warten
      });
      return opening.then(() => {
        while (db && queue.length) run(queue.shift(), false);
      });
    };
    const run = (fn, retry = true) => {
      if (!db) { queue.push(fn); open(); return; }
      try {
        const t = db.transaction('pics', 'readwrite');
        t.onabort = t.onerror = () => { if (retry) { db = null; queue.push(fn); open(); } };
        fn(t.objectStore('pics'));
      } catch (e) {
        db = null; // Verbindung verloren (z. B. nach langem Hintergrund) – neu öffnen und nochmal
        if (retry) { queue.push(fn); open(); }
      }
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
              if (c) { if (!mem.has(c.key)) mem.set(c.key, c.value); c.continue(); } else res();
            };
            req.onerror = () => res();
          } catch (e) { res(); }
        });
      },
      get: (id) => mem.get(id) || null,
      put(id, val) { mem.set(id, val); run((s) => s.put(val, id)); },
      del(id) { mem.delete(id); run((s) => s.delete(id)); },
      clear() { mem.clear(); run((s) => s.clear()); },
      all: () => mem,
    };
  })();

  /** Lädt eine Stift-Ebene (Blob oder Data-URL) als Bild. */
  function loadInkImage(b) {
    return new Promise((res) => {
      if (!b) { res(null); return; }
      const img = new Image();
      const url = b instanceof Blob ? URL.createObjectURL(b) : b;
      img.onload = () => { if (b instanceof Blob) URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { if (b instanceof Blob) URL.revokeObjectURL(url); res(null); };
      img.src = url;
    });
  }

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
        if (st.b instanceof Blob) {
          const url = URL.createObjectURL(st.b);
          img.onload = img.onerror = () => URL.revokeObjectURL(url);
          img.src = url;
        } else img.src = st.b;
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

  /**
   * Flächen-Karte: das Bild ohne Linien, jede Fläche in einer eigenen Kennfarbe.
   * Damit weiß die App für jeden Punkt, zu welcher (sichtbaren) Fläche er gehört.
   */
  function buildAreaMap(pic) {
    return new Promise((res) => {
      const holder = document.createElement('div');
      holder.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="${MAP}" height="${MAP}" shape-rendering="crispEdges"><rect data-i="bg" x="0" y="0" width="800" height="800"/>${pic.svg}</svg>`;
      const svg = holder.firstElementChild;
      svg.querySelectorAll('*').forEach((el) => {
        if (el.hasAttribute('data-i')) {
          const id = el.dataset.i === 'bg' ? 1 : +el.dataset.i + 2;
          el.setAttribute('fill', `rgb(${id},0,0)`);
        } else if (el.tagName !== 'g' && el.tagName !== 'title') el.setAttribute('fill', 'none');
        el.setAttribute('stroke', 'none');
      });
      const xml = new XMLSerializer().serializeToString(svg);
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = c.height = MAP;
          const x = c.getContext('2d', { willReadFrequently: true });
          x.imageSmoothingEnabled = false;
          x.drawImage(img, 0, 0, MAP, MAP);
          const d = x.getImageData(0, 0, MAP, MAP).data;
          const ids = new Uint8Array(MAP * MAP).fill(255);
          const box = {};
          const count = {};
          for (let k = 0, p = 0; p < ids.length; p++, k += 4) {
            if (d[k + 3] < 250 || d[k + 1] || d[k + 2]) continue;
            const r = d[k];
            if (r < 1 || r > 60) continue;
            const id = r - 1; // 0 = Hintergrund, 1.. = Fläche 0..
            ids[p] = id;
            count[id] = (count[id] || 0) + 1;
            const px = p % MAP;
            const py = (p / MAP) | 0;
            const b = box[id] || (box[id] = { x0: px, y0: py, x1: px, y1: py });
            if (px < b.x0) b.x0 = px; if (px > b.x1) b.x1 = px;
            if (py < b.y0) b.y0 = py; if (py > b.y1) b.y1 = py;
          }
          c.width = c.height = 0;
          res({ pic: pic.id, ids, box, count });
        } catch (e) { res(null); }
      };
      img.onerror = () => res(null);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }
  const regionMapId = (i) => (i === 'bg' ? 0 : +i + 1);

  // ---------------------------------------------------------------- Navigation
  let current = { s: 'boot' };
  const scrollMem = {};
  // Kurz nach einem Bildschirmwechsel werden Tipps ignoriert: so trifft ein Doppeltipp
  // nicht versehentlich etwas auf dem neuen Bildschirm.
  let lockUntil = 0;
  const locked = () => performance.now() < lockUntil;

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
    lockUntil = performance.now() + 380;
    $('#home').hidden = state.s !== 'home';
    $('#cat').hidden = state.s !== 'cat';
    $('#paint').hidden = state.s !== 'paint';
    if (state.s === 'home') renderHome();
    else if (state.s === 'cat') renderCat(state.cat);
    else if (state.s === 'paint') enterPaint(state.pic);
    if (state.s !== 'paint') maybeReload();
  }
  addEventListener('popstate', (e) => render(e.state || { s: 'home' }));

  /**
   * Knopf auf Fingerdruck auslösen (beim Loslassen), nicht über "click":
   * Ein Handy macht aus einem Tipp keinen click, wenn gleichzeitig ein anderer
   * Finger oder der Handballen den Bildschirm berührt.
   */
  function onTap(container, selector, fn) {
    const downs = new Map();
    container.addEventListener('pointerdown', (e) => {
      const b = e.target.closest && e.target.closest(selector);
      if (!b || !container.contains(b)) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      downs.set(e.pointerId, b);
    });
    container.addEventListener('pointerup', (e) => {
      const b = downs.get(e.pointerId);
      downs.delete(e.pointerId);
      if (!b || locked()) return;
      const r = b.getBoundingClientRect();
      const tol = 24;
      if (e.clientX < r.left - tol || e.clientX > r.right + tol || e.clientY < r.top - tol || e.clientY > r.bottom + tol) return;
      b._tapAt = performance.now();
      fn(b, e);
    });
    container.addEventListener('pointercancel', (e) => downs.delete(e.pointerId));
    // Tastatur (Enter/Leertaste) löst weiterhin über click aus; echte Tipps sind oben schon erledigt
    container.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest(selector);
      if (!b || !container.contains(b)) return;
      if (e.detail !== 0) return;
      if (b._tapAt && performance.now() - b._tapAt < 800) return;
      fn(b, e);
    });
  }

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
  // Kacheln-Raster lassen sich scrollen – dort bleibt es beim normalen click
  $('#catGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.cat-card');
    if (!b || locked()) return;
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
      const st = validState(p, store.get(p.id));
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
    if (!b || locked()) return;
    snd.unlock();
    snd.tap();
    nav({ s: 'paint', pic: b.dataset.pic });
  });
  onTap($('#cat .bar'), '[data-act="back"]', goBack);

  /** Gespeicherter Zustand passt nicht mehr zum (geänderten) Bild? Dann Flächenfarben verwerfen. */
  function validState(pic, saved) {
    if (!saved) return null;
    if (saved.h && pic.h && saved.h !== pic.h) return { f: {}, b: saved.b || null, done: false, t: saved.t || 0 };
    return saved;
  }

  // -------------------------------------------------------------------- Malen
  const S = {
    pic: null, st: null, els: null, canvas: null, ctx: null, area: null,
    tool: 'fill', color: COLORS[0].k, undo: [], dirty: false, brushDirty: false,
    hue: 0, celebrated: false, restoring: false, token: null, patterns: null,
  };
  const sheet = $('#sheet');
  let saveTimer = 0;
  const inkPending = new Map(); // Bild-ID → Promise der gerade gespeicherten Stift-Ebene

  // --- Schnappschüsse für "Rückgängig" (wiederverwendet, damit der Speicher nicht volläuft)
  const snapPool = [];
  function snapshot() {
    try {
      const c = snapPool.pop() || document.createElement('canvas');
      if (c.width !== CANVAS) { c.width = CANVAS; c.height = CANVAS; }
      const x = c.getContext('2d');
      if (!x) return null;
      x.globalCompositeOperation = 'copy';
      x.drawImage(S.canvas, 0, 0);
      x.globalCompositeOperation = 'source-over';
      return c;
    } catch (e) { return null; }
  }
  function releaseSnap(c) {
    if (!c) return;
    if (snapPool.length < 7) snapPool.push(c);
    else { c.width = 0; c.height = 0; }
  }
  const releaseEntries = (list) => list.forEach((u) => releaseSnap(u.snap));

  function enterPaint(picId) {
    const pic = PIC[picId];
    const saved = validState(pic, store.get(picId));
    S.pic = pic;
    S.st = saved ? { f: { ...saved.f }, b: saved.b || null, done: !!saved.done, t: saved.t || 0 } : { f: {}, b: null, done: false, t: 0 };
    S.st.ink = !!S.st.b;
    S.st.seq = 0;
    const stack = buildStack(pic, S.st, true);
    S.els = stack.els;
    S.canvas = stack.canvas;
    S.ctx = stack.canvas.getContext('2d', { willReadFrequently: true });
    S.patterns = null;
    S.area = null;
    S.undo = [];
    S.dirty = false;
    S.brushDirty = false;
    S.celebrated = S.st.done || isComplete();
    sheet.replaceChildren(stack.root);
    if (S.tool === 'eraser') setTool('fill', true);
    // gespeicherten Stift wiederherstellen – bis dahin nicht malen, sonst gerät die Reihenfolge durcheinander
    const token = {};
    S.token = token;
    const pending = inkPending.get(pic.id);
    if (pending || S.st.b) {
      S.restoring = true;
      Promise.resolve(pending || S.st.b)
        .then((b) => {
          if (S.token !== token) return null;
          if (b) S.st.b = b;
          return loadInkImage(S.st.b);
        })
        .then((img) => {
          if (S.token !== token) return;
          if (img) S.ctx.drawImage(img, 0, 0, CANVAS, CANVAS);
          else { S.st.b = null; S.st.ink = false; }
        })
        .finally(() => { if (S.token === token) S.restoring = false; });
    } else S.restoring = false;
    buildAreaMap(pic).then((m) => { if (S.token === token) S.area = m; });
    $('#picName').textContent = pic.name;
    layout();
    speak(pic.name);
  }

  function leavePaint() {
    finishGroup(true);
    persist();
    const id = S.pic && S.pic.id;
    const canvas = S.canvas;
    // Stift-Ebene erst freigeben, wenn sie fertig gespeichert ist
    const p = id && inkPending.get(id);
    if (canvas) {
      if (p) p.then(() => { canvas.width = 0; canvas.height = 0; });
      else { canvas.width = 0; canvas.height = 0; }
    }
    releaseEntries(S.undo);
    S.undo = [];
    S.pic = null;
    S.token = null;
    S.area = null;
    S.canvas = null;
    S.ctx = null;
    sheet.replaceChildren();
  }

  function saveRecord(pic, st) {
    if (!Object.keys(st.f).length && !st.b && !st.done) { store.del(pic.id); return; }
    store.put(pic.id, { f: { ...st.f }, b: st.b, done: st.done, t: Date.now(), h: pic.h });
  }

  function persist() {
    clearTimeout(saveTimer);
    if (!S.pic || !S.dirty) return;
    S.dirty = false;
    const pic = S.pic;
    const st = S.st;
    if (S.brushDirty) {
      S.brushDirty = false;
      if (!st.ink) st.b = null;
      else {
        // im Hintergrund als Bild speichern (blockiert die App nicht)
        const seq = ++st.seq;
        const canvas = S.canvas;
        const p = new Promise((res) => {
          try { canvas.toBlob((blob) => res(blob), 'image/png'); } catch (e) { res(null); }
        });
        inkPending.set(pic.id, p);
        p.then((blob) => {
          if (inkPending.get(pic.id) === p) inkPending.delete(pic.id);
          if (!blob || seq !== st.seq) return; // inzwischen gibt es einen neueren Stand
          st.b = blob;
          saveRecord(pic, st);
        });
      }
    }
    saveRecord(pic, st);
  }
  function touchState() {
    S.dirty = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 900);
  }
  addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finishGroup(true);
      persist();
    } else {
      snd.resumeIfOpen();
      maybeReload();
    }
  });
  addEventListener('pagehide', () => { finishGroup(true); persist(); });

  function setRegion(i, key) {
    const el = S.els[i];
    if (!el) return;
    if (key) S.st.f[i] = key;
    else delete S.st.f[i];
    el.setAttribute('fill', paintOf(key));
    if (!key) S.celebrated = false;
  }

  function suggested(i) {
    if (i === 'bg') return S.pic.bg || '#dff3ff';
    return S.els[i].getAttribute('data-c') || '#ffd21f';
  }

  // --- Gesten auf dem Blatt: jeder Finger einzeln, ein gemeinsamer Rückgängig-Schritt
  const ptrs = new Map(); // pointerId → { last, first, erasing }
  let group = null; // { changes, snap, ink, picId, fb, cleared }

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
  function inkAt(p, rad = 6) {
    if (!S.st.ink) return false;
    try {
      const x0 = Math.max(0, Math.round(p.x) - rad);
      const y0 = Math.max(0, Math.round(p.y) - rad);
      const d = S.ctx.getImageData(x0, y0, Math.min(2 * rad + 1, CANVAS - x0), Math.min(2 * rad + 1, CANVAS - y0)).data;
      for (let k = 3; k < d.length; k += 4) if (d[k] > 24) return true;
    } catch (e) { /* egal */ }
    return false;
  }
  function ensureSnap() {
    if (!group || group.snap !== undefined) return;
    group.snap = snapshot(); // kann null sein, wenn kein Speicher mehr frei ist – malen geht trotzdem
  }

  /** Stift-Farbe innerhalb einer (sichtbaren) Fläche wegnehmen, damit die neue Füllfarbe zu sehen ist. */
  function clearInkIn(i) {
    if (!S.st.ink || !S.area || S.area.pic !== S.pic.id) return false;
    const id = regionMapId(i);
    const b = S.area.box[id];
    if (!b) return false;
    const sc = CANVAS / MAP;
    const x0 = b.x0 * sc;
    const y0 = b.y0 * sc;
    const w = (b.x1 - b.x0 + 1) * sc;
    const h = (b.y1 - b.y0 + 1) * sc;
    let img;
    try { img = S.ctx.getImageData(x0, y0, w, h); } catch (e) { return false; }
    const d = img.data;
    const ids = S.area.ids;
    let removed = 0;
    for (let y = 0; y < h; y++) {
      const row = ((y0 + y) / sc | 0) * MAP;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4 + 3;
        if (!d[o]) continue;
        if (ids[row + ((x0 + x) / sc | 0)] === id) { d[o] = 0; removed++; }
      }
    }
    if (!removed) return false;
    ensureSnap(); // vor dem Ändern sichern
    S.ctx.putImageData(img, x0, y0);
    S.brushDirty = true;
    return true;
  }

  function changeRegion(i, key) {
    const prev = S.st.f[i] || null;
    if (prev === key) return false;
    if (!group.changes.has(i)) group.changes.set(i, prev);
    setRegion(i, key);
    return true;
  }
  function pulse(i, e, cols, n) {
    const el = S.els[i];
    if (el && el.animate) el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
    if (e) fx.burst(e.clientX, e.clientY, cols, n);
  }
  const burstColors = (key) => (!key ? ['#ffffff', '#cfd6dc'] : key[0] === 'p' ? RAINBOW : [key, '#ffffff', '#ffd21f']);

  // Muster für den Stift (dieselben Muster wie beim Ausmalen)
  function inkPattern(key) {
    if (!S.patterns) S.patterns = {};
    if (S.patterns[key] !== undefined) return S.patterns[key];
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    const starPath = (cx, cy, r, col) => {
      x.fillStyle = col;
      x.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? r * 0.42 : r;
        x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      }
      x.closePath();
      x.fill();
    };
    const heart = (cx, cy, s, col) => {
      x.save();
      x.translate(cx, cy);
      x.scale(s, s);
      x.fillStyle = col;
      x.fill(new Path2D('M0 9 C-16 -2 -10 -14 0 -6 C10 -14 16 -2 0 9 Z'));
      x.restore();
    };
    let ok = true;
    if (key === 'p:punkte') {
      c.width = c.height = 88; x.fillStyle = '#fff0a8'; x.fillRect(0, 0, 88, 88);
      x.fillStyle = '#ff5d8f'; x.beginPath(); x.arc(22, 22, 15, 0, 7); x.arc(66, 66, 15, 0, 7); x.fill();
    } else if (key === 'p:streifen') {
      const s = 106; c.width = c.height = s; x.fillStyle = '#e8f6ff'; x.fillRect(0, 0, s, s);
      x.strokeStyle = '#3fa9ff'; x.lineWidth = 37.5; x.lineCap = 'butt';
      for (let k = -1; k <= 2; k++) { x.beginPath(); x.moveTo(k * s - s, -s); x.lineTo(k * s + 2 * s, 2 * s); x.stroke(); }
    } else if (key === 'p:sterne') {
      c.width = c.height = 112; x.fillStyle = '#2c3aa8'; x.fillRect(0, 0, 112, 112);
      starPath(30, 30, 18, '#ffe14d'); starPath(85, 82, 14, '#fff6c2');
    } else if (key === 'p:herzen') {
      c.width = c.height = 100; x.fillStyle = '#ffd6e6'; x.fillRect(0, 0, 100, 100);
      heart(25, 28, 1.6, '#ff3b7f'); heart(75, 78, 1.6, '#ff3b7f');
    } else if (key === 'p:konfetti') {
      c.width = c.height = 125; x.fillStyle = '#ffffff'; x.fillRect(0, 0, 125, 125);
      [[20, 22, 11, '#ff4d4d'], [72, 15, 9, '#3fa9ff'], [105, 50, 11, '#ffd21f'], [42, 65, 10, '#4cd964'], [85, 92, 11, '#a65cff'], [18, 105, 9, '#ff9f1c']]
        .forEach(([cx, cy, r, col]) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); });
    } else ok = false;
    S.patterns[key] = ok && S.ctx ? S.ctx.createPattern(c, 'repeat') : null;
    return S.patterns[key];
  }

  function strokeTo(pt, p) {
    const ctx = S.ctx;
    ensureSnap();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (S.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 90;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      const k = S.color;
      if (k === 'p:regenbogen') {
        S.hue = (S.hue + 5) % 360;
        ctx.strokeStyle = `hsl(${S.hue} 92% 56%)`;
      } else if (k[0] === 'p') ctx.strokeStyle = inkPattern(k) || inkOf(k);
      else ctx.strokeStyle = k;
      ctx.lineWidth = 46;
      S.st.ink = true;
    }
    ctx.beginPath();
    ctx.moveTo(pt.last.x, pt.last.y);
    ctx.lineTo(p.x + 0.01, p.y + 0.01);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    pt.last = p;
    S.brushDirty = true;
  }

  function handlePoint(e, pt) {
    const tool = S.tool;
    const p = canvasPoint(e);
    if (tool === 'crayon') {
      strokeTo(pt, p);
      return;
    }
    const i = regionAt(e);
    if (tool === 'eraser') {
      // Stift-Farbe unter dem Finger wird wegradiert; wo keine ist, wird die Fläche wieder weiß.
      if (inkAt(p, 30)) {
        if (!pt.erasing) snd.erase();
        pt.erasing = true;
        strokeTo(pt, p);
      } else {
        pt.erasing = false;
        pt.last = p;
        if (i !== null && changeRegion(i, null)) { pulse(i, e, burstColors(null), 3); snd.erase(); }
      }
      return;
    }
    pt.last = p;
    if (i === null) return;
    const key = tool === 'magic' ? suggested(i) : S.color;
    let cleared = false;
    if (!group.cleared.has(i)) { group.cleared.add(i); cleared = clearInkIn(i); }
    const changed = changeRegion(i, key);
    if (changed || cleared) {
      pulse(i, e, burstColors(key), 7);
      if (tool === 'magic') snd.magic(); else snd.pop();
    } else if (pt.first && !group.fb.has(i)) {
      // Fläche hat schon diese Farbe: trotzdem zeigen, dass der Tipp angekommen ist
      group.fb.add(i);
      pulse(i, e, burstColors(key), 4);
      if (tool === 'magic') snd.magic(); else snd.soft();
    }
  }

  function startGroup() {
    group = { changes: new Map(), snap: undefined, ink: S.st.ink, picId: S.pic.id, fb: new Set(), cleared: new Set() };
  }
  /** Gemeinsamen Schritt aller Finger abschließen (für "Rückgängig", Speichern, Fertig-Prüfung). */
  function finishGroup(force) {
    if (force) ptrs.clear();
    const g = group;
    group = null;
    if (!g) return;
    if (!S.pic || g.picId !== S.pic.id) { releaseSnap(g.snap); return; }
    const ch = Array.from(g.changes);
    const drew = g.snap !== undefined;
    if (ch.length || drew) {
      pushUndo({ ch, snap: drew ? g.snap : null, ink: g.ink, drew });
      touchState();
      checkDone(drew);
    } else releaseSnap(g.snap);
  }

  sheet.addEventListener('pointerdown', (e) => {
    if (!S.pic || S.restoring || locked()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    snd.unlock();
    // Neuer "erster" Finger, obwohl noch einer gemerkt ist? Dann ist der alte längst weg (verlorenes Loslassen).
    if (e.isPrimary && ptrs.size) finishGroup(true);
    try { sheet.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
    if (!group) startGroup();
    const pt = { last: canvasPoint(e), first: true, erasing: false };
    ptrs.set(e.pointerId, pt);
    handlePoint(e, pt);
    pt.first = false;
  });
  sheet.addEventListener('pointermove', (e) => {
    const pt = ptrs.get(e.pointerId);
    if (!pt || !group || !S.pic) return;
    e.preventDefault();
    const evs = (S.tool === 'crayon' || S.tool === 'eraser') && e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (evs && evs.length) evs.forEach((ev) => handlePoint(ev, pt));
    else handlePoint(e, pt);
  });
  const endPointer = (e) => {
    if (!ptrs.delete(e.pointerId)) return;
    if (!ptrs.size) finishGroup(false);
  };
  sheet.addEventListener('pointerup', endPointer);
  sheet.addEventListener('pointercancel', endPointer);
  sheet.addEventListener('lostpointercapture', endPointer);

  function pushUndo(entry) {
    S.undo.push(entry);
    if (S.undo.length > 40) releaseEntries(S.undo.splice(0, S.undo.length - 40));
    // Stift-Schnappschüsse sind groß: nur die letzten 6 behalten
    let snaps = 0;
    for (let k = S.undo.length - 1; k >= 0; k--) {
      if (S.undo[k].snap && ++snaps > 6) { releaseEntries(S.undo.splice(0, k + 1)); break; }
    }
  }

  function undo() {
    if (!S.pic || S.restoring) return;
    finishGroup(true);
    const u = S.undo.pop();
    if (!u) { snd.nope(); wiggle($('#btnUndo')); return; }
    snd.undo();
    for (const [i, prev] of u.ch) setRegion(i, prev);
    if (u.snap) {
      S.ctx.globalCompositeOperation = 'copy';
      S.ctx.drawImage(u.snap, 0, 0);
      S.ctx.globalCompositeOperation = 'source-over';
      releaseSnap(u.snap);
    } else if (u.drew) {
      // kein Schnappschuss möglich gewesen (Speicher voll): wenigstens den Zustand ehrlich halten
    }
    if (u.snap || u.drew) { S.st.ink = u.ink; S.brushDirty = true; }
    if (u.done !== undefined) S.st.done = u.done;
    if (isComplete()) S.celebrated = true; // nach Rückgängig nicht erneut feiern
    touchState();
  }

  function clearAll() {
    if (!S.pic || S.restoring) return;
    finishGroup(true);
    const ch = Object.keys(S.st.f).map((i) => [i, S.st.f[i]]);
    if (!ch.length && !S.st.ink) { snd.nope(); wiggle($('#btnClear')); return; }
    snd.clear();
    const entry = { ch, snap: null, ink: S.st.ink, drew: false, done: S.st.done };
    if (S.st.ink) {
      entry.snap = snapshot();
      entry.drew = true;
      S.ctx.clearRect(0, 0, CANVAS, CANVAS);
      S.st.ink = false;
      S.brushDirty = true;
    }
    for (const [i] of ch) setRegion(i, null);
    S.st.done = false; // "Neu anfangen": Stern weg, beim nächsten Fertigmalen wird wieder gefeiert
    S.celebrated = false;
    pushUndo(entry);
    touchState();
  }

  /** Alle Flächen bemalt? Auch mit dem Stift ausgemalte Flächen zählen (mehr als gut die Hälfte bedeckt). */
  function isComplete(inked) {
    if (!S.pic) return false;
    for (let i = 0; i < S.pic.n; i++) {
      if (S.st.f[i]) continue;
      if (inked && inked.has(i)) continue;
      return false;
    }
    return true;
  }
  function inkCoverage() {
    const a = S.area;
    if (!a || a.pic !== S.pic.id || !S.st.ink) return null;
    let d;
    try { d = S.ctx.getImageData(0, 0, CANVAS, CANVAS).data; } catch (e) { return null; }
    const hit = {};
    const tot = {};
    const sc = CANVAS / MAP;
    for (let my = 1; my < MAP; my += 3) {
      for (let mx = 1; mx < MAP; mx += 3) {
        const id = a.ids[my * MAP + mx];
        if (id === 255 || id === 0) continue;
        tot[id] = (tot[id] || 0) + 1;
        if (d[((my * sc) * CANVAS + mx * sc) * 4 + 3] > 128) hit[id] = (hit[id] || 0) + 1;
      }
    }
    const res = new Set();
    for (const id in tot) if ((hit[id] || 0) / tot[id] >= 0.55) res.add(+id - 1);
    return res;
  }
  function checkDone(drew) {
    if (S.celebrated || !S.pic) return;
    if (!isComplete(drew || S.st.ink ? inkCoverage() : null)) return;
    S.celebrated = true;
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

  // --- Knöpfe auf dem Malbildschirm (Fingerdruck statt click)
  onTap($('#topbar'), '#btnUndo, #btnClear, [data-act="back"]', (b) => {
    snd.unlock();
    if (b.id === 'btnUndo') undo();
    else if (b.id === 'btnClear') clearAll();
    else goBack();
  });

  function setTool(t, quiet) {
    S.tool = t;
    $$('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    if (!quiet) { snd.tick(); speak(TOOL_NAMES[t]); }
  }
  onTap($('#tools'), '.tool', (b) => { snd.unlock(); setTool(b.dataset.tool); });

  function setColor(k, quiet) {
    S.color = k;
    $$('.swatch').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    document.documentElement.style.setProperty('--ink', inkOf(k));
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
    onTap(pal, '.swatch', (b) => { snd.unlock(); setColor(b.dataset.k); });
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
    if (!e.target.closest || !e.target.closest('.cat-grid, .pic-grid, .modal-card')) e.preventDefault(); // kein Gummiband-Scrollen der Seite
  }, { passive: false });

  // --- Bild als PNG speichern / teilen (für Eltern, gedrückt halten und loslassen)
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
    const c = document.createElement('canvas');
    try {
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
        try { await navigator.share({ files: [file], title: S.pic ? S.pic.name : 'Ausmalbild' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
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
    } finally {
      c.width = 0;
      c.height = 0;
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

  /**
   * Knopf, der gedrückt gehalten werden muss (damit Kinder ihn nicht versehentlich auslösen).
   * Ein zweiter Finger oder Verrutschen bricht ab. onRelease: erst beim Loslassen auslösen.
   */
  const holdCancels = [];
  function holdButton(btn, ms, onHold, opts = {}) {
    let timer = 0;
    let pid = null;
    let x0 = 0;
    let y0 = 0;
    let ready = false;
    const cancel = () => {
      clearTimeout(timer);
      timer = 0;
      pid = null;
      ready = false;
      btn.classList.remove('holding', 'ready');
    };
    holdCancels.push(cancel);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pid !== null) { cancel(); return; } // zweiter Finger / ganze Hand: abbrechen
      pid = e.pointerId;
      x0 = e.clientX;
      y0 = e.clientY;
      btn.style.setProperty('--hold', ms + 'ms');
      btn.classList.add('holding');
      timer = setTimeout(() => {
        timer = 0;
        btn.classList.remove('holding');
        if (opts.onRelease) { ready = true; btn.classList.add('ready'); return; }
        cancel();
        onHold();
      }, ms);
    });
    btn.addEventListener('pointermove', (e) => {
      if (e.pointerId === pid && Math.hypot(e.clientX - x0, e.clientY - y0) > 30) cancel();
    });
    btn.addEventListener('pointerup', (e) => {
      if (e.pointerId !== pid) return;
      const wasReady = ready;
      const tooShort = !!timer;
      cancel();
      if (wasReady) onHold();
      else if (tooShort) { wiggle(btn); if (opts.hint) toast(opts.hint); }
    });
    btn.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) cancel(); });
    btn.addEventListener('click', (e) => { if (e.detail === 0) onHold(); }); // Tastatur
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) holdCancels.forEach((c) => c()); });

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
  holdButton($('#btnParent'), 1500, openParent, { hint: 'Für Eltern: gedrückt halten' });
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
  holdButton($('#btnReset'), 3000, () => {
    inkPending.clear();
    store.clear();
    toast('Alle Bilder sind wieder leer');
    $('#parent').hidden = true;
    renderHome();
  }, { hint: '3 Sekunden gedrückt halten' });
  // Speichern/Teilen: halten, dann loslassen (Teilen braucht ein echtes Loslassen des Fingers)
  holdButton($('#btnSave'), 1000, exportPng, { onRelease: true });

  // ---------------------------------------------------------------- Allgemeines
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('dragstart', (e) => e.preventDefault());
  addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // --- Offline-Cache und Aktualisierung
  // Eine neue Version wird im Hintergrund geladen; neu gestartet wird erst, wenn nicht gerade gemalt wird.
  let reloadPending = false;
  let reloading = false;
  function maybeReload() {
    if (!reloadPending || reloading || current.s === 'paint' || document.hidden) return;
    reloading = true;
    Promise.all(Array.from(inkPending.values())).finally(() => location.reload());
  }
  // beim Entwickeln auf localhost nur mit ?sw=1 (sonst sieht man Änderungen nicht)
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && (!isLocal || /[?&]sw=1/.test(location.search))) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return; // erster Besuch: nichts neu laden
      reloadPending = true;
      maybeReload();
    });
    addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then((reg) => {
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      }).catch(() => {});
    });
  }
  if ('speechSynthesis' in window) {
    try { speechSynthesis.getVoices(); } catch (e) { /* egal */ }
  }

  // ---------------------------------------------------------------------- Start
  buildPalette();
  setColor(COLORS[0].k, true);
  setTool('fill', true);
  layout();
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    const st = history.state && history.state.s ? history.state : { s: 'home' };
    if (!history.state) history.replaceState(st, '');
    render(st);
  };
  // Nie mit leerer Startseite hängen bleiben, falls der Speicher nicht antwortet
  const loading = store.loadAll();
  loading.then(() => {
    if (!started) start();
    else if (current.s === 'home') renderHome(); // nur Sterne/„Meine Bilder“ nachtragen
  });
  setTimeout(start, 2000);
})();
