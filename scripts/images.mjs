// npm run images
// Reads originals/*.jpg and writes responsive AVIF + WebP + JPEG into site/img/.
//  - only new or changed photos are processed (content hash)
//  - EXIF/GPS is stripped (sharp drops all metadata unless asked to keep it)
//  - writes site/img/meta.json (width/height/widths per photo)
//  - appends entries for new photos to site/photos.json (never edits existing ones)
//  - writes site/og.jpg from the first photo in photos.json
import { readdir, readFile, writeFile, rm, mkdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import exifr from 'exifr';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'originals');
const OUT = path.join(root, 'site', 'img');
const META = path.join(OUT, 'meta.json');
const MANIFEST = path.join(root, 'site', 'photos.json');

const WIDTHS = [640, 1024, 1600, 2400];
const JPEG_MAX = 1600; // JPEG is only the fallback, so skip the huge size
const QUALITY = { avif: 55, webp: 78, jpg: 80 };
const exists = (p) => stat(p).then(() => true, () => false);
const readJson = async (p, fallback) => ((await exists(p)) ? JSON.parse(await readFile(p, 'utf8')) : fallback);

const files = (await readdir(SRC)).filter((f) => /\.(jpe?g)$/i.test(f)).sort();
await mkdir(OUT, { recursive: true });
const meta = await readJson(META, {});

function widthsFor(origW) {
  const w = WIDTHS.filter((x) => x < origW);
  w.push(Math.min(origW, WIDTHS[WIDTHS.length - 1]));
  return w;
}
const outName = (id, w, ext) => `${id}-${w}.${ext}`;

let processed = 0;
for (const file of files) {
  const buf = await readFile(path.join(SRC, file));
  const hash = createHash('sha1').update(buf).digest('hex').slice(0, 8);
  const stem = path.parse(file).name;
  const id = `${stem}-${hash}`;
  const prev = meta[file];
  if (prev && prev.id === id) {
    const okAll = await Promise.all(prev.widths.map((w) => exists(path.join(OUT, outName(id, w, 'avif')))));
    if (okAll.every(Boolean)) continue;
  }
  // remove stale outputs of an older version of this file
  for (const old of await readdir(OUT)) {
    if (old.startsWith(`${stem}-`) && /-[0-9a-f]{8}-\d+\.(avif|webp|jpg)$/.test(old) && !old.startsWith(`${id}-`)) {
      await rm(path.join(OUT, old));
    }
  }
  // autorotate by EXIF orientation, then work with the real pixel size
  const base = await sharp(buf).rotate().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = base.info;
  const widths = widthsFor(W);
  for (const w of widths) {
    const img = () => sharp(base.data).resize({ width: w, withoutEnlargement: true });
    await img().avif({ quality: QUALITY.avif, effort: 4 }).toFile(path.join(OUT, outName(id, w, 'avif')));
    await img().webp({ quality: QUALITY.webp }).toFile(path.join(OUT, outName(id, w, 'webp')));
    if (w <= JPEG_MAX) {
      await img().jpeg({ quality: QUALITY.jpg, mozjpeg: true }).toFile(path.join(OUT, outName(id, w, 'jpg')));
    }
  }
  meta[file] = { id, w: W, h: H, widths, jpgWidths: widths.filter((w) => w <= JPEG_MAX) };
  processed++;
  console.log(`✓ ${file}  ${W}×${H}  →  ${widths.join(', ')}`);
}

// drop meta (and files) for originals that no longer exist
for (const file of Object.keys(meta)) {
  if (!files.includes(file)) {
    for (const old of await readdir(OUT)) if (old.startsWith(`${meta[file].id}-`)) await rm(path.join(OUT, old));
    delete meta[file];
    console.log(`– removed ${file}`);
  }
}
await writeFile(META, JSON.stringify(meta, null, 1) + '\n');

// manifest: append entries for photos that are not listed yet
const manifest = await readJson(MANIFEST, []);
const listed = new Set(manifest.map((p) => p.file).filter(Boolean));
let added = 0;
for (const file of files) {
  if (listed.has(file)) continue;
  let date = '';
  try {
    const ex = await exifr.parse(path.join(SRC, file), ['DateTimeOriginal', 'CreateDate']);
    const d = ex?.DateTimeOriginal || ex?.CreateDate;
    if (d instanceof Date && !isNaN(d)) date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  } catch {}
  manifest.push({ file, band: '', venue: '', date });
  added++;
}
if (added) {
  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`+ added ${added} new entries to site/photos.json (fill in band and venue)`);
}

// Open Graph image: first photo in the manifest, 1200px wide, no metadata
const first = manifest.find((p) => meta[p.file]);
if (first) {
  await sharp(path.join(SRC, first.file)).rotate().resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(root, 'site', 'og.jpg'));
}
console.log(`${processed} photo(s) processed, ${files.length - processed} up to date.`);
