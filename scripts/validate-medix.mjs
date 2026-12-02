import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const failures = [];
const pass = (message) => console.log('PASS  ' + message);
const fail = (message) => failures.push(message);
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const exists = (file) => fs.existsSync(path.join(root, file));

for (const file of ['index.html', 'manifest.json', 'sw.js', 'assets/css/main.css', 'assets/js/app.js', 'assets/js/table-filters.js']) {
  if (exists(file)) pass('File inti tersedia: ' + file);
  else fail('File inti tidak ditemukan: ' + file);
}

const html = read('index.html');
for (const match of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)=["']([^"']+)["'][^>]*>/gi)) {
  const ref = match[1];
  if (/^(?:https?:)?\/\//i.test(ref) || /^(?:data:|#)/i.test(ref)) continue;
  const clean = decodeURIComponent(ref.split(/[?#]/)[0]);
  if (clean && !exists(clean)) fail('Referensi lokal index.html tidak ditemukan: ' + ref);
}
if (!failures.some((x) => x.includes('Referensi lokal'))) pass('Referensi aset lokal pada index.html valid');

const manifest = JSON.parse(read('manifest.json'));
for (const icon of manifest.icons || []) {
  if (!exists(icon.src)) fail('Ikon PWA tidak ditemukan: ' + icon.src);
}
if ((manifest.icons || []).length) pass('Manifest PWA dan ikon dapat dibaca');

const sw = read('sw.js');
const shell = [...sw.matchAll(/['"]\.\/([^'"]+)['"]/g)].map((m) => m[1]).filter(Boolean);
for (const item of shell) {
  if (item !== '' && !exists(item)) fail('APP_SHELL service worker tidak ditemukan: ' + item);
}
if (shell.length) pass('Seluruh referensi APP_SHELL service worker tersedia');

for (const file of fs.readdirSync(path.join(root, 'assets/js')).filter((name) => name.endsWith('.js'))) {
  const target = path.join('assets/js', file);
  const result = spawnSync(process.execPath, ['--check', target], { cwd: root, encoding: 'utf8' });
  if (result.status === 0) pass('Sintaks JavaScript valid: ' + target);
  else fail('Sintaks JavaScript gagal: ' + target + '\n' + (result.stderr || result.stdout));
}

const app = read('assets/js/app.js');
const labelStart = app.indexOf('MEDIX Smart Asset Tag');
const labelEnd = app.indexOf('function mundurKeMenuSebelumnya', labelStart);
if (labelStart < 0 || labelEnd < 0) {
  fail('Blok Smart Asset Tag tidak ditemukan untuk pemeriksaan label');
} else {
  const labelCode = app.slice(labelStart, labelEnd);
  if (/kodeAlat|kodeAset|assetCode|No\\. Inventaris|KODE ASET/i.test(labelCode)) {
    fail('Ditemukan referensi kode internal pada renderer label aset');
  } else {
    pass('Renderer label aset tidak mencetak kode internal');
  }
  if (!labelCode.includes('medixBuildQrValue(alat)') || !labelCode.includes('medixBuildQrValue(a)')) {
    fail('Payload QR canonical tidak ditemukan pada seluruh jalur label');
  } else {
    pass('Jalur label tetap menggunakan payload QR canonical');
  }
}

if (failures.length) {
  console.error('\\nVALIDATION FAILED');
  for (const failure of failures) console.error('- ' + failure);
  process.exit(1);
}
console.log('\\nMEDIX static validation passed.');
