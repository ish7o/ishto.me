// npm run texture  (run once; output is committed as site/wall.webp)
// A small tiling tile of warm cream plaster: fine grain only. Per-pixel noise
// has no low-frequency content, so it tiles without visible seams.
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = 256;
let s = 1234567;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;

const base = [243, 234, 214]; // warm cream
const px = Buffer.alloc(S * S * 3);
for (let i = 0; i < S * S; i++) {
  const n = gauss() * 3.2;                 // fine grain
  const fleck = rnd() > 0.9965 ? -9 : 0;   // the odd tiny fleck of paint
  px[i * 3] = Math.round(base[0] + n + fleck);
  px[i * 3 + 1] = Math.round(base[1] + n + fleck);
  px[i * 3 + 2] = Math.round(base[2] + n * 0.9 + fleck);
}
await sharp(px, { raw: { width: S, height: S, channels: 3 } })
  .webp({ quality: 82 })
  .toFile(path.join(root, 'site', 'wall.webp'));
console.log('site/wall.webp written');
