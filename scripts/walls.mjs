// npm run walls  (run once; outputs are committed)
// Wall textures for the dark variants:
//   site/wall-dark.webp    dark painted wall (backstage): fine grain + faint roller mottling, tiles seamlessly
//   site/tiles-black.svg   black glossy subway tiles, running bond, light grey grout
//   site/tiles-grime.svg   dirty off-white subway tiles, running bond, dark grimy grout
// The SVGs hold one 10 x 12 block of tiles (every tile has its own tone). CSS scales them with
// background-size = tile size (var --tw/--th) * (10, 12), so the tile size is a CSS variable.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => path.join(root, 'site', f);
const seeded = (seed) => { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const clamp = (v, a = 0, b = 255) => Math.max(a, Math.min(b, v));

/* ───────── dark painted wall ───────── */
{
  const S = 256, rnd = seeded(7654321);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const waves = Array.from({ length: 7 }, () => ({             // integer wavenumbers => seamless
    kx: Math.floor(rnd() * 5) + 1, ky: Math.floor(rnd() * 5) + 1, px: rnd() * 6.28, py: rnd() * 6.28, a: 0.5 + rnd() * 0.9,
  }));
  const base = [26, 25, 28];                                    // #1a191c: near-black with a hint of blue
  const px = Buffer.alloc(S * S * 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let m = 0;
    for (const w of waves) m += w.a * Math.sin((2 * Math.PI * w.kx * x) / S + w.px) * Math.cos((2 * Math.PI * w.ky * y) / S + w.py);
    const n = gauss() * 1.7 + m * 0.45;                        // grain + roller mottling, both faint
    const fleck = rnd() > 0.9975 ? 7 : 0;                       // the odd chip of lighter paint
    const i = (y * S + x) * 3;
    px[i] = clamp(Math.round(base[0] + n + fleck));
    px[i + 1] = clamp(Math.round(base[1] + n + fleck));
    px[i + 2] = clamp(Math.round(base[2] + n * 1.05 + fleck));
  }
  await sharp(px, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 90 }).toFile(out('wall-dark.webp'));
  console.log('site/wall-dark.webp written');
}

/* ───────── subway tiles ───────── */
const TW = 64, TH = 32, NC = 10, NR = 12, G = 3;                // tile cell, columns, rows, grout width (css px at desktop size)
const hex = (c) => '#' + c.map((v) => clamp(Math.round(v)).toString(16).padStart(2, '0')).join('');

function tiles({ file, seed, grout, tone, extras }) {
  const rnd = seeded(seed);
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;
  const W = NC * TW, H = NR * TH;
  const parts = [];
  // each tile: its own tone; odd courses are shifted by half a tile (running bond)
  const grid = Array.from({ length: NR }, () => Array.from({ length: NC }, () => tone(rnd, gauss)));
  const drawTile = (t, x, y) => {
    parts.push(`<rect x="${(x + G / 2).toFixed(1)}" y="${(y + G / 2).toFixed(1)}" width="${TW - G}" height="${TH - G}" rx="1.2" fill="${hex(t.c)}"/>`);
    parts.push(...t.deco(x + G / 2, y + G / 2));
  };
  for (let r = 0; r < NR; r++) {
    const off = r % 2 ? -TW / 2 : 0;
    for (let c = 0; c < NC; c++) drawTile(grid[r][c], c * TW + off, r * TH);
    if (r % 2) drawTile(grid[r][0], NC * TW + off, r * TH);      // the tile that wraps around the right edge
  }
  const grime = extras ? extras(rnd, W, H) : [];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + `<defs>`
    + `<linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${file.includes('black') ? 0.17 : 0.2}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1f0c" stop-opacity="0"/><stop offset="1" stop-color="#2a1f0c" stop-opacity="1"/></linearGradient>`
    + `<linearGradient id="d" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`
    + `<rect id="s" width="${TW - G}" height="6" fill="url(#a)"/>`
    + `<rect id="e" width="${TW - G}" height="7" fill="url(#b)"/>`
    + `</defs>`
    + `<rect width="${W}" height="${H}" fill="${grout}"/>`
    + parts.join('') + grime.join('') + `</svg>`;
  return svg.replace(/\.0(?=["\s])/g, '');
}

// glazed edge on every tile: a lighter top edge, plus a faint line right at the top
const glaze = (x, y, line) => [
  `<use href="#s" x="${x.toFixed(1)}" y="${y.toFixed(1)}"/>`,
  `<rect x="${(x + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${TW - G - 2}" height="1" fill="#fff" fill-opacity="${line}"/>`,
];

await writeFile(out('tiles-black.svg'), tiles({
  file: 'tiles-black.svg', seed: 424242, grout: '#686868',
  tone: (rnd, gauss) => {
    const l = 21 + gauss() * 3.2, wob = rnd() > 0.86 ? 7 : 0;      // a few tiles are a little lighter
    const c = [l + wob, l + wob, l + 1.5 + wob];
    const gl = rnd() < 0.3;                                         // some tiles catch a bit more light
    return { c, deco: (x, y) => [...glaze(x, y, 0.11),
      ...(gl ? [`<rect x="${(x + 4).toFixed(1)}" y="${(y + 9).toFixed(1)}" width="${TW - G - 8}" height="6" fill="url(#d)" fill-opacity="0.045"/>`] : [])] };
  },
}));
console.log('site/tiles-black.svg written');

await writeFile(out('tiles-grime.svg'), tiles({
  file: 'tiles-grime.svg', seed: 99173, grout: '#2a2a2a',
  tone: (rnd, gauss) => {
    const dark = rnd() < 0.16 ? 24 + rnd() * 16 : 0;                // some tiles clearly darker
    const l = 190 + gauss() * 7 - dark;
    const c = [l, l - 2.5 - rnd() * 3, l - 15 - rnd() * 7];         // grey-yellow, never clean white
    const stains = [], n = Math.floor(rnd() * 3.2);
    for (let k = 0; k < n; k++) stains.push([rnd(), rnd(), 5 + rnd() * 11, 2 + rnd() * 4, 0.05 + rnd() * 0.09]);
    const dirty = rnd() < 0.8, streak = rnd() < 0.2;
    const sx = rnd(), sw = 3 + rnd() * 5, sh = 10 + rnd() * 14;
    return { c, deco: (x, y) => [
      ...glaze(x, y, 0.13),
      ...stains.map(([u, v, rx, ry, a]) => `<ellipse cx="${(x + rx + 3 + u * (TW - G - 2 * rx - 6)).toFixed(1)}" cy="${(y + ry + 2 + v * (TH - G - 2 * ry - 4)).toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="#3a2d10" fill-opacity="${a.toFixed(3)}"/>`),
      ...(dirty ? [`<use href="#e" x="${x.toFixed(1)}" y="${(y + TH - G - 7).toFixed(1)}" opacity="${(0.1 + rnd() * 0.16).toFixed(2)}"/>`] : []),
      ...(streak ? [`<rect x="${(x + 3 + sx * (TW - G - sw - 6)).toFixed(1)}" y="${y.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" fill="#3a2d10" fill-opacity="0.07"/>`] : []),
    ] };
  },
  extras: (rnd, W, H) => {
    const g = [];
    for (let k = 0; k < 90; k++) {                                  // grime sitting in the grout: dark smudges, a few mouldy-light bits
      const horiz = rnd() < 0.65, len = 14 + rnd() * 90;
      const row = horiz ? 1 + Math.floor(rnd() * (NR - 1)) : Math.floor(rnd() * NR), col = Math.floor(rnd() * NC);
      const light = rnd() < 0.12;
      const fill = light ? '#8a8571' : '#000', op = light ? 0.2 : 0.3 + rnd() * 0.3;
      if (horiz) {
        const x = Math.min(col * TW + rnd() * TW, W - len);
        g.push(`<rect x="${x.toFixed(1)}" y="${(row * TH - G / 2).toFixed(1)}" width="${len.toFixed(1)}" height="${G}" fill="${fill}" fill-opacity="${op.toFixed(2)}"/>`);
      } else {
        const vl = Math.min(len * 0.3, TH - G);
        const off = row % 2 ? -TW / 2 : 0;
        const x = col * TW + off;
        if (x < G || x > W - G) continue;
        g.push(`<rect x="${(x - G / 2).toFixed(1)}" y="${(row * TH + G / 2 + rnd() * (TH - G - vl)).toFixed(1)}" width="${G}" height="${vl.toFixed(1)}" fill="${fill}" fill-opacity="${op.toFixed(2)}"/>`);
      }
    }
    return g;
  },
}));
console.log('site/tiles-grime.svg written');
