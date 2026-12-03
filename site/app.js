/* The photo wall. Plain vanilla JS, no dependencies.
 *
 * Data: photos.json + img/meta.json are inlined into index.html by `npm run page`.
 * Everything "random" is seeded by filename, so the wall is identical on every load.
 */
(() => {
  'use strict';

  const { photos: ALL, meta } = JSON.parse(document.getElementById('photo-data').textContent);
  const rowsEl = document.getElementById('rows');

  /* Future: non-photo wall objects, e.g. { "type": "object", "file": "drumsticks.png", "width": 18, "link": "..." }.
   * They would be rendered as extra pieces in the same flow (see buildObject below); for now they are skipped. */
  const photos = ALL.filter((p) => !p.type || p.type === 'photo');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ───────── seeded randomness ───────── */
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
  }
  function mulberry32(a) {
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const rng = (seed) => mulberry32(xmur3(seed)());

  /* ───────── captions ───────── */
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(s) {
    const m = /^(\d{4})(?:-(\d{1,2}))?/.exec(String(s || '').trim());
    if (!m) return String(s || '').trim();
    return m[2] ? `${MONTHS[Math.min(+m[2], 12) - 1] || ''} ${m[1]}`.trim() : m[1];
  }
  function captionParts(p) {
    const band = (p.band || '').trim();
    const rest = [(p.venue || '').trim(), fmtDate(p.date)].filter(Boolean).join(' · ');
    return { band, rest };
  }
  // Captions on the wall: nothing at all unless there is a band or a venue (a date alone is noise).
  // The lightbox still uses captionParts, so a date-only photo shows its date there.
  function wallCaption(p) {
    return (p.band || '').trim() || (p.venue || '').trim() ? captionParts(p) : { band: '', rest: '' };
  }
  function altText(p, i) {
    if (p.alt) return p.alt;
    const { band, venue } = { band: (p.band || '').trim(), venue: (p.venue || '').trim() };
    return ['Concert photo', band && `of ${band}`, venue && `at ${venue}`].filter(Boolean).join(' ') + (band || venue ? '' : ` ${i + 1}`);
  }
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.append(e); return e; };

  /* ───────── mounts ───────── */
  const MOUNTS = ['tape', 'frame', 'pin', 'string'];
  const FRAMES = ['oak', 'walnut', 'black', 'pale'];
  const PINS = ['red', 'blue', 'yellow', 'green', 'white', 'black'];
  // Photos without a manual `mount` get one by seeded quota, so the mix is right at any count:
  // ~40% tape, ~35% frame, ~15% pin, ~10% string (strings are runs of 2–3 neighbouring photos).
  // The shuffle is seeded by filename, so it is identical on every load.
  function resolveMounts() {
    const N = photos.length;
    const out = photos.map((p) => (MOUNTS.includes(p.mount) ? p.mount : null));
    const have = (m) => out.filter((x) => x === m).length;
    const free = () => out.map((_, i) => i).filter((i) => !out[i]);
    const byHash = (salt) => free().sort((a, b) => rng(photos[a].file + salt)() - rng(photos[b].file + salt)());

    let wantString = Math.max(0, Math.round(N * 0.12) - have('string'));
    for (const s of byHash(':string')) {
      if (wantString < 2) break;
      if (out[s]) continue;
      const size = Math.min(rng(photos[s].file + ':ssize')() < 0.5 ? 2 : 3, wantString);
      let k = 0;
      while (k < size && s + k < N && !out[s + k]) k++;
      if (k < 2) continue;
      for (let j = 0; j < k; j++) out[s + j] = 'string';
      wantString -= k;
    }
    if (!out[0]) out[0] = 'frame';                    // the strongest photo (first in the manifest) hangs big
    const wantPin = Math.max(0, Math.round(N * 0.15) - have('pin'));
    const wantFrame = Math.max(0, Math.round(N * 0.35) - have('frame'));
    byHash(':mount').forEach((i, n) => { out[i] = n < wantPin ? 'pin' : n < wantPin + wantFrame ? 'frame' : 'tape'; });
    return out;
  }

  /* ───────── breakpoints ───────── */
  const colsNow = () => (innerWidth < 640 ? 1 : innerWidth < 1024 ? 2 : 3);

  /* ───────── pieces (one DOM element per photo, reused across layouts) ───────── */
  const mounts = resolveMounts();
  const pieces = [];
  const firstScreenCount = colsNow() === 3 ? 3 : 2;

  function makePicture(i, sizes, { eager, high, alt }) {
    const p = photos[i], m = meta[p.file];
    const pic = document.createElement('picture');
    const set = (ext, widths) => widths.map((w) => `img/${m.id}-${w}.${ext} ${w}w`).join(', ');
    for (const [type, ext] of [['image/avif', 'avif'], ['image/webp', 'webp']]) {
      const s = el('source', '', pic);
      s.type = type; s.srcset = set(ext, m.widths); s.sizes = sizes;
    }
    const img = el('img', '', pic);
    img.src = `img/${m.id}-${m.jpgWidths[m.jpgWidths.length - 1]}.jpg`;
    img.srcset = set('jpg', m.jpgWidths);
    img.sizes = sizes;
    img.width = m.w; img.height = m.h; img.alt = alt;
    img.decoding = 'async';
    img.loading = eager ? 'eager' : 'lazy';
    if (high) img.fetchPriority = 'high';
    return { pic, img };
  }

  // Torn masking-tape outline: ragged short ends, slightly wobbly long edges.
  function tornPolygon(r) {
    const n = 9, pts = [];
    const edge = (x, y) => `${x.toFixed(1)}% ${y.toFixed(1)}%`;
    pts.push(edge(r() * 5, r() * 4));
    for (const x of [28, 52, 76]) pts.push(edge(x + (r() - 0.5) * 6, r() * 5));          // top edge wobble
    pts.push(edge(100 - r() * 5, r() * 4));
    for (let k = 1; k < n; k++) pts.push(edge(100 - r() * 8, (k / n) * 100 + (r() - 0.5) * 5)); // right end, jagged
    pts.push(edge(100 - r() * 5, 100 - r() * 4));
    for (const x of [76, 52, 28]) pts.push(edge(x + (r() - 0.5) * 6, 100 - r() * 5));     // bottom edge wobble
    pts.push(edge(r() * 5, 100 - r() * 4));
    for (let k = n - 1; k >= 1; k--) pts.push(edge(r() * 8, (k / n) * 100 + (r() - 0.5) * 5)); // left end, jagged
    return `polygon(${pts.join(',')})`;
  }

  const TAPE_COLORS = ['#ecdca0', '#efe2b4', '#e6d28f', '#f0e6c4', '#e9d9a6'];
  function addTape(parent, r, seed) {
    const gaffer = rng(seed + ':gaffer');                   // separate stream: never shifts the cream look
    const corners = r() < 0.62;
    const strips = corners ? [['3.2cqw', 'left'], ['calc(100% - 3.2cqw)', 'right']] : [['50%', 'mid']];
    for (const [x, kind] of strips) {
      const t = el('span', 'tape', parent);
      const w = 14 + r() * 10, h = 5.2 + r() * 2;
      const ang = kind === 'left' ? -(30 + r() * 20) : kind === 'right' ? 30 + r() * 20 : (r() - 0.5) * 10;
      t.style.cssText = `--tx:${x};--ty:${-(h * 0.55).toFixed(2)}cqw;--tw:${w.toFixed(1)}cqw;--th:${h.toFixed(1)}cqw;--tr:${ang.toFixed(1)}deg;`
        + `--tc:${TAPE_COLORS[Math.floor(r() * TAPE_COLORS.length)]};--to:${(0.82 + r() * 0.12).toFixed(2)};`
        + `--wp:${(15 + r() * 70).toFixed(0)}%;--wa:${(78 + r() * 34).toFixed(0)}deg;--clip:${tornPolygon(r)}`;
      t.dataset.k = gaffer() < 0.3 ? 's' : 'b';             // gaffer colour on dark walls: silver or black (walls.css)
    }
  }

  function createPiece(i) {
    const p = photos[i], m = meta[p.file], mount = mounts[i];
    const r = rng(p.file + ':look');
    const sign = r() < 0.5 ? -1 : 1;
    const rot = sign * (0.5 + r() * 1.5);                    // ±0.5° … 2°
    const alt = altText(p, i);
    const { band, rest } = wallCaption(p);
    const eager = i < firstScreenCount;

    const root = el('div', 'piece');
    root.dataset.index = i;
    const sizes = '30vw';
    const { pic, img } = makePicture(i, sizes, { eager, high: eager, alt });
    const btn = el('button', 'photo');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.append(pic);
    btn.addEventListener('click', () => openLightbox(i, { push: true }));

    const handCaption = () => {
      const c = el('p', 'cap-hand');
      if (band) el('span', '', c).textContent = band;
      if (rest) el('span', band ? 'sub' : '', c).textContent = rest;
      return c;
    };

    if (mount === 'frame') {
      const fr = p.frame && FRAMES.includes(p.frame) ? p.frame : FRAMES[Math.floor(r() * FRAMES.length)];
      const mat = ['mat-s', 'mat-m', 'mat-l'][Math.floor(r() * 3)];
      const frame = el('div', `frame f-${fr}`, root);
      const matEl = el('div', `mat ${mat}`, frame);
      matEl.append(btn);
      const c = el('p', 'cap-mat', matEl);
      if (band) el('b', '', el('span', '', c)).textContent = band;
      if (rest) el('span', '', c).textContent = rest;
    } else {
      const print = el('div', 'print', root);
      if (mount === 'tape') addTape(print, r, p.file);
      if (mount === 'pin') {
        const px = `${(50 + (r() - 0.5) * 8).toFixed(1)}%`;
        el('span', 'dimple', print).style.setProperty('--px', px);        // pressure dimple in the paper
        const pin = el('span', `pin pin-${PINS[Math.floor(r() * PINS.length)]}`, print);
        pin.style.setProperty('--px', px);
        pin.style.setProperty('--pt', `${((r() - 0.5) * 16).toFixed(1)}deg`); // head tilt
      }
      if (mount === 'string') { el('span', 'peg', print); root.classList.add('hung'); }
      print.append(btn);
      root.append(handCaption());
    }
    root.style.setProperty('--rot', mount === 'string' ? (rot * 0.6).toFixed(2) : rot.toFixed(2));
    return { el: root, btn, img, pic, mount, rot: mount === 'string' ? rot * 0.6 : rot, aspect: m.w / m.h, sizeEls: [...pic.querySelectorAll('source'), img] };
  }

  /* Hook for later: wall objects (shelf, drumsticks…) — transparent PNGs placed in the same flow.
  function buildObject(item) { … } */

  /* ───────── layout ───────── */
  let layoutCols = 0;
  const num = (v) => +v.toFixed(2);

  function setSizes(pc, vw) { for (const e of pc.sizeEls) e.sizes = `${Math.round(vw)}vw`; }

  function place(pc, { w, dx = 0, dy = 0, ml = 0 }) {
    const s = pc.el.style;
    s.setProperty('--w', num(w)); s.setProperty('--dx', num(dx)); s.setProperty('--dy', num(dy)); s.setProperty('--ml', num(ml));
    setSizes(pc, w);
  }

  /* Width in vw by mount: framed pictures are big, taped and pinned prints are small.
   * Each entry is [desktop, tablet, phone], each [min, max]. Phones stay big for everything. */
  const WIDTHS = {
    frame: [[24, 30], [38, 44], [78, 84]],
    string: [[24, 28], [36, 40], [76, 80]],
    tape: [[17, 22], [26, 32], [68, 74]],
    pin: [[17, 22], [26, 32], [68, 74]],
  };
  const MAX_SCALE = 1.3;                                    // how far a row may stretch its pieces to fill the wall
  function pieceWidth(i, cols) {
    const [lo, hi] = WIDTHS[mounts[i]][3 - cols];
    let w = lo + (hi - lo) * rng(photos[i].file + ':pw' + cols)();
    if (cols > 1 && pieces[i].aspect > 1.2) w *= 1.12;     // a strong landscape may hang a bit bigger
    return w;
  }
  const maxWidth = (i, cols) => WIDTHS[mounts[i]][3 - cols][1] * MAX_SCALE * (cols > 1 && pieces[i].aspect > 1.2 ? 1.12 : 1);

  /* Rows are packed to FILL the wall: pieces are added until the row is full, then scaled to fit,
   * so a row holds 2–4 pieces (desktop) with no big holes, yet row insets and offsets keep it from reading as columns. */
  const GAP = 2.4;                                          // wall between pieces, vw
  function rowCfg(first, cols) {
    const rr = rng(photos[first].file + ':row' + cols);
    const padL = rr() * 2.5, padR = rr() * 2.5, a = rr();
    return {
      padL, padR,
      fill: 91 - padL - padR - rr() * 3,                    // usable width for this row, vw
      align: a < 0.4 ? 'center' : a < 0.7 ? 'flex-start' : 'flex-end',
      pull: rr() * 1.2,                                     // rows tuck up into the one above by this much (vw)
    };
  }

  function normalRow(idxs, cols, rowNo, cfg) {
    const row = el('div', 'row');
    if (cols === 1) {
      row.style.justifyContent = 'flex-start';
      const i = idxs[0], r = rng(photos[i].file + ':p1');
      const w = pieceWidth(i, 1);
      const edge = 3 + r() * 3;
      const ml = rowNo % 2 === 0 ? edge : 100 - w - edge;
      place(pieces[i], { w, dx: (r() - 0.5) * 1.2, ml });
      row.append(pieces[i].el);
      return row;
    }
    row.style.paddingLeft = `calc(var(--side) + ${num(cfg.padL)}vw)`;
    row.style.paddingRight = `calc(var(--side) + ${num(cfg.padR)}vw)`;
    row.style.alignItems = cfg.align;
    row.style.justifyContent = 'space-between';
    row.style.marginBottom = `calc(var(--gap) - ${num(cfg.pull)}vw)`;
    let ws = idxs.map((i) => pieceWidth(i, cols));
    const avail = cfg.fill - GAP * (ws.length - 1);
    const scale = avail / ws.reduce((a, b) => a + b, 0);     // fill the row, relative sizes stay
    ws = ws.map((w, k) => Math.min(w * scale, maxWidth(idxs[k], cols)));
    const slack = cfg.fill - (ws.reduce((a, b) => a + b, 0) + GAP * (ws.length - 1));
    if (ws.length > 1 && slack > 3) {               // pieces hit their size cap: hang them together, not far apart
      row.style.justifyContent = 'center';
      row.style.columnGap = `${num(GAP + Math.min(slack / ws.length, 5))}vw`;
      row.style.paddingLeft = `calc(var(--side) + ${num(cfg.padL + rng(photos[idxs[0]].file + ':sl')() * slack * 0.5)}vw)`;
    }
    idxs.forEach((i, k) => {
      const r = rng(photos[i].file + ':j' + cols);
      let ml = 0;
      if (idxs.length === 1) {                      // a lone piece hangs off-centre, like a person placed it
        row.style.justifyContent = 'flex-start';
        ml = r() * Math.max(0, cfg.fill - ws[k]);
      }
      place(pieces[i], { w: ws[k], dx: (r() - 0.5) * 1.2, dy: (r() - 0.5) * 2 * 1.5, ml });
      row.append(pieces[i].el);
    });
    return row;
  }

  function stringRow(idxs, cols) {
    const n = idxs.length, cell = 100 / n;
    const droop = cols === 1 ? 5.5 : cols === 2 ? 3.8 : 3.2;     // depth of the sag at the middle, in vw
    const c = droop * 2, y0 = 1.5, H = y0 + droop + 3;
    const yAt = (x) => { const t = (x - 1.5) / 97; return y0 + 2 * t * (1 - t) * c; };
    const row = el('div', 'row string');
    row.style.setProperty('--n', n); row.style.setProperty('--H', H); row.style.setProperty('--sy', 0);
    row.innerHTML = `<svg class="cord" viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true">
      <path class="c-sh" d="M1.65 ${y0 + 0.3} Q50.15 ${y0 + c + 0.3} 98.65 ${y0 + 0.3}"/>
      <path class="c-tw" d="M1.5 ${y0} Q50 ${y0 + c} 98.5 ${y0}"/>
      <path class="c-tw2" d="M1.5 ${y0} Q50 ${y0 + c} 98.5 ${y0}"/>
      <path class="c-tw3" d="M1.5 ${y0} Q50 ${y0 + c} 98.5 ${y0}"/>
      <circle class="nl" cx="1.5" cy="${y0}" r=".7"/><circle class="nl" cx="98.5" cy="${y0}" r=".7"/>
      <circle class="nl-h" cx="1.35" cy="${y0 - 0.15}" r=".22"/><circle class="nl-h" cx="98.35" cy="${y0 - 0.15}" r=".22"/></svg>`;
    idxs.forEach((i, k) => {
      const pc = pieces[i], r = rng(photos[i].file + ':s' + cols);
      const w = Math.min(pieceWidth(i, cols) * (n === 1 && cols > 1 ? 1.15 : 1), cell * 0.88);
      place(pc, { w, dx: (r() - 0.5) * 1.4 });
      pc.el.style.setProperty('--cy', num(yAt((k + 0.5) * cell)));
      row.append(pc.el);
    });
    return row;
  }

  function layout() {
    const cols = colsNow();
    layoutCols = cols;
    const frag = document.createDocumentFragment();
    let pending = [], pendW = 0, cfg = null, rowNo = 0;
    const flush = () => { if (pending.length) { frag.append(normalRow(pending, cols, rowNo++, cfg)); pending = []; pendW = 0; } };
    const cap = cols === 3 ? 4 : cols === 2 ? 3 : 1;
    const add = (i) => {
      const w = pieceWidth(i, cols);
      // add while the row still fits when squeezed by up to ~12%; otherwise start a new row
      if (pending.length && (pending.length >= cap || (pendW + w) * 0.88 + GAP * pending.length > cfg.fill)) flush();
      if (!pending.length) cfg = rowCfg(i, cols);
      pending.push(i); pendW += w;
    };
    const maxStr = cols === 3 ? 3 : cols === 2 ? 2 : 1;
    for (let i = 0; i < photos.length;) {
      if (mounts[i] !== 'string') {
        add(i++);
        continue;
      }
      flush();
      let j = i;
      while (j < photos.length && mounts[j] === 'string') j++;
      const run = j - i, groups = Math.ceil(run / maxStr);
      for (let g = 0, at = i; g < groups; g++) {                  // split a long run into even strings
        const size = Math.ceil((run - (at - i)) / (groups - g));
        frag.append(stringRow(Array.from({ length: size }, (_, k) => at + k), cols));
        at += size; rowNo++;
      }
      i = j;
    }
    flush();
    rowsEl.replaceChildren(frag);
    if (lb.open) pieces[lb.i].el.classList.add('off');
  }

  photos.forEach((_, i) => pieces.push(createPiece(i)));

  /* ═════════════════ Lightbox ═════════════════ */
  const lbEl = document.getElementById('lb');
  const stage = document.getElementById('lb-stage');
  const capEl = document.getElementById('lb-cap');
  const pageEl = document.getElementById('page');
  const btnClose = document.getElementById('lb-close');
  const btnPrev = document.getElementById('lb-prev');
  const btnNext = document.getElementById('lb-next');
  const preload = el('div', '', lbEl);
  preload.setAttribute('aria-hidden', 'true');
  preload.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none';
  const lb = { open: false, closing: false, i: 0, frame: null, cache: new Map(), suppressClick: false };
  const EASE_OUT = 'cubic-bezier(.2,.8,.2,1)';
  const SH_LIFT = '0 22px 60px rgba(0,0,0,.55), 0 5px 14px rgba(0,0,0,.4)';
  const SH_WALL = '1px 2px 2px rgba(0,0,0,.3), 3px 5px 8px rgba(0,0,0,.25)';

  function hiPicture(i) {
    let hit = lb.cache.get(i);
    if (!hit) {
      const { pic, img } = makePicture(i, '100vw', { eager: true, high: false, alt: altText(photos[i], i) });
      pic.className = 'lb-hi';
      const ready = () => pic.classList.add('ready');
      img.addEventListener('load', ready);
      if (img.complete && img.naturalWidth) ready();
      preload.append(pic);
      hit = pic; lb.cache.set(i, hit);
    }
    return hit;
  }
  function trimCache(i) {
    const n = photos.length;
    for (const k of [...lb.cache.keys()]) {
      const d = Math.min(Math.abs(k - i), n - Math.abs(k - i));
      if (d > 2) { lb.cache.get(k).remove(); lb.cache.delete(k); }
    }
  }
  const wrap = (i) => (i + photos.length) % photos.length;

  function fitSize(m) {
    const r = stage.getBoundingClientRect(), cs = getComputedStyle(stage);
    const aw = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = r.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const s = Math.min(aw / m.w, ah / m.h);
    return { w: Math.max(1, Math.round(m.w * s)), h: Math.max(1, Math.round(m.h * s)) };
  }

  function mountSlide(i) {
    const p = photos[i], m = meta[p.file], pc = pieces[i];
    const frame = el('div', 'lb-frame');
    const low = el('img', 'lb-low', frame);
    low.alt = '';
    low.src = pc.img.complete && pc.img.naturalWidth && pc.img.currentSrc ? pc.img.currentSrc : `img/${m.id}-${m.jpgWidths[0]}.jpg`;
    const hi = hiPicture(i);
    frame.append(hi);
    const { w, h } = fitSize(m);
    frame.style.width = w + 'px'; frame.style.height = h + 'px';
    stage.replaceChildren(frame);
    lb.frame = frame;
    // caption
    const { band, rest } = captionParts(p);
    capEl.replaceChildren();
    if (band) el('b', '', capEl).textContent = band;
    if (band && rest) capEl.append(' · ');
    if (rest) capEl.append(rest);
    // preload neighbours
    hiPicture(wrap(i + 1)); hiPicture(wrap(i - 1));
    trimCache(i);
    return frame;
  }

  function sourceBox(pc) {
    const b = pc.btn.getBoundingClientRect();
    const tilt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tilt'));   // 0 on tile walls
    return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: pc.btn.offsetWidth, rot: pc.rot * (Number.isNaN(tilt) ? 1 : tilt) };
  }
  function flipTransform(box, frame) {
    const f = frame.getBoundingClientRect();
    const fw = frame.offsetWidth;
    return `translate(${(box.cx - (f.left + f.width / 2)).toFixed(1)}px,${(box.cy - (f.top + f.height / 2)).toFixed(1)}px) scale(${(box.w / fw).toFixed(4)}) rotate(${box.rot}deg)`;
  }
  function inView(pc) {
    const r = pc.el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }
  function revealPiece(pc) {
    if (!inView(pc)) pc.el.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function openLightbox(i, { push }) {
    if (lb.open || lb.closing) return;
    lb.open = true; lb.i = i; lb.trigger = document.activeElement;
    const pc = pieces[i];
    revealPiece(pc);
    pageEl.inert = true;
    lbEl.hidden = false;
    const frame = mountSlide(i);
    if (push) history.pushState({ lb: 1 }, '', `#photo-${i + 1}`);
    const box = sourceBox(pc);
    pc.el.classList.add('off');
    void lbEl.offsetWidth;
    lbEl.classList.add('on');
    if (reduceMotion.matches) frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    else frame.animate([{ transform: flipTransform(box, frame), boxShadow: SH_WALL }, { transform: 'none', boxShadow: SH_LIFT }], { duration: 300, easing: EASE_OUT });
    btnClose.focus({ preventScroll: true });
  }

  function finishClose() {
    const pc = pieces[lb.i];
    pc.el.classList.remove('off');
    lbEl.classList.remove('on');
    lbEl.hidden = true;
    stage.replaceChildren();
    pageEl.inert = false;
    lb.open = false; lb.closing = false;
    (pc.btn || lb.trigger)?.focus({ preventScroll: true });
  }

  function closeAnimated() {
    if (!lb.open || lb.closing) return;
    lb.closing = true;
    const pc = pieces[lb.i], frame = lb.frame;
    lbEl.classList.remove('on');
    let anim;
    if (reduceMotion.matches || !inView(pc)) anim = frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
    else anim = frame.animate([{ transform: 'none', boxShadow: SH_LIFT }, { transform: flipTransform(sourceBox(pc), frame), boxShadow: SH_WALL }], { duration: 280, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    anim.finished.then(finishClose, finishClose);
  }

  function requestClose() {
    if (!lb.open || lb.closing) return;
    if (/^#photo-\d+$/.test(location.hash)) history.back(); // popstate does the closing
    else closeAnimated();
  }

  function show(i, dir) {
    if (lb.closing) return;
    i = wrap(i);
    if (i === lb.i) return;
    pieces[lb.i].el.classList.remove('off');
    lb.i = i;
    const pc = pieces[i];
    revealPiece(pc);
    pc.el.classList.add('off');
    const frame = mountSlide(i);
    if (reduceMotion.matches) frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 });
    else frame.animate([{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE_OUT });
    if (/^#photo-\d+$/.test(location.hash)) history.replaceState({ lb: 1 }, '', `#photo-${i + 1}`);
  }
  const go = (d) => show(lb.i + d, d);

  btnClose.addEventListener('click', requestClose);
  btnPrev.addEventListener('click', () => go(-1));
  btnNext.addEventListener('click', () => go(1));
  lbEl.addEventListener('click', (e) => {
    if (lb.suppressClick) { lb.suppressClick = false; return; }
    if (!e.target.closest('.lb-frame, .lb-btn')) requestClose();
  });
  lbEl.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });

  document.addEventListener('keydown', (e) => {
    if (!lb.open) return;
    if (e.key === 'Escape') { e.preventDefault(); requestClose(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'Tab') {
      const f = [btnClose, btnPrev, btnNext], at = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(at + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });

  // swipe (touch, pen, mouse drag)
  stage.addEventListener('pointerdown', (e) => {
    if (!lb.open || lb.closing || e.button > 0) return;
    lb.suppressClick = false;                       // a swipe never fires a click, so don't let the flag outlive it
    const sx = e.clientX, sy = e.clientY;
    let dx = 0, dy = 0, moved = false;
    const frame = lb.frame;
    const move = (ev) => {
      dx = ev.clientX - sx; dy = ev.clientY - sy;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
      if (moved && Math.abs(dx) > Math.abs(dy)) frame.style.transform = `translateX(${dx}px)`;
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (moved) lb.suppressClick = true;
      if (moved && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) { frame.style.transform = ''; go(dx < 0 ? 1 : -1); }
      else if (moved) { frame.style.transform = ''; if (!reduceMotion.matches) frame.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 160, easing: EASE_OUT }); }
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });

  // history: opening pushes #photo-N, Back closes the viewer instead of leaving the site
  const indexFromHash = () => { const m = /^#photo-(\d+)$/.exec(location.hash); const n = m ? +m[1] - 1 : -1; return n >= 0 && n < photos.length ? n : null; };
  addEventListener('popstate', () => {
    const i = indexFromHash();
    if (i === null) closeAnimated();
    else if (!lb.open) openLightbox(i, { push: false });
    else if (i !== lb.i) show(i, i > lb.i ? 1 : -1);
  });

  addEventListener('resize', () => {
    if (colsNow() !== layoutCols) layout();
    if (lb.open && !lb.closing && lb.frame) {
      const { w, h } = fitSize(meta[photos[lb.i].file]);
      lb.frame.style.width = w + 'px'; lb.frame.style.height = h + 'px';
    }
  });

  /* ───────── go ───────── */
  layout();
  const startAt = indexFromHash();
  if (startAt !== null) {                       // landed on a #photo-N link: make Back go to the plain wall
    history.replaceState(null, '', location.pathname + location.search);
    openLightbox(startAt, { push: true });
  }
})();
