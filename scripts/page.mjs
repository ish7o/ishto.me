// npm run page
// Renders src/index.template.html -> site/index.html using site.config.json,
// and inlines photos.json + img/meta.json so the wall can render without extra requests.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => readFile(path.join(root, p), 'utf8');
const config = JSON.parse(await rd('site.config.json'));
const photos = JSON.parse(await rd('site/photos.json'));
const meta = JSON.parse(await rd('site/img/meta.json'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ver = async (p) => createHash('sha1').update(await readFile(path.join(root, p))).digest('hex').slice(0, 8);

const missing = photos.filter((p) => !meta[p.file]).map((p) => p.file);
if (missing.length) {
  console.error(`photos.json lists files that are not in originals/ (or images were not built): ${missing.join(', ')}`);
  process.exit(1);
}

const handle = config.instagram.replace(/^@/, '');
const title = `${config.name} — Live music photography, ${config.city}`;
const description = `Live music photography from ${config.city}, Poland: shoegaze, emo, indie and rock shows. Photos by ${config.name}.`;
const data = JSON.stringify({ photos, meta }).replace(/</g, '\\u003c');

const vars = {
  name: esc(config.name),
  city: esc(config.city),
  title: esc(title),
  description: esc(description),
  email: esc(config.email),
  instagramHandle: esc(handle),
  instagramUrl: esc(`https://instagram.com/${handle}`),
  about: esc(config.about),
  bands: config.bands.map((b) => `<li>${esc(b)}</li>`).join(''),
  year: String(new Date().getFullYear()),
  url: esc(config.siteUrl.replace(/\/$/, '') + '/'),
  ogImage: esc(config.siteUrl.replace(/\/$/, '') + '/og.jpg'),
  cssVer: await ver('site/style.css'),
  wallsVer: await ver('site/walls.css'),
  jsVer: await ver('site/app.js'),
  data,
};

let html = await rd('src/index.template.html');
html = html.replace(/\{\{(\w+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`Unknown template variable ${m}`);
  return vars[k];
});
await writeFile(path.join(root, 'site/index.html'), html);
console.log(`site/index.html written (${photos.length} photos)`);
