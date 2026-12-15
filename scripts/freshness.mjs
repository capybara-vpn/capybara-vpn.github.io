#!/usr/bin/env node
/**
 * Отчёт свежести страниц для CI (GITHUB_STEP_SUMMARY).
 *
 * Учитывает не только файл страницы, но и локальные импорты (данные, layout,
 * компоненты), чтобы изменение цен или общих блоков отражалось в отчёте.
 * Показывает страницы, которые не правились дольше порога (по умолчанию 30 дней).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES_DIR = path.join(ROOT, 'src', 'pages');
const SOURCE_EXT = new Set(['.astro', '.ts', '.tsx', '.js', '.mjs']);

const args = process.argv.slice(2);
const daysIdx = args.indexOf('--days');
const THRESHOLD = daysIdx >= 0 ? Number(args[daysIdx + 1]) || 30 : 30;

const dateCache = new Map();

function isDirty(file) {
  try {
    return !!execFileSync('git', ['status', '--porcelain', '--', file], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return false;
  }
}

function fileDate(file) {
  if (dateCache.has(file)) return dateCache.get(file);
  let value = '';
  if (isDirty(file)) {
    try {
      value = statSync(file).mtime.toISOString();
    } catch {
      value = '';
    }
  }
  if (!value) {
    try {
      value = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      value = '';
    }
  }
  if (!value) {
    try {
      value = statSync(file).mtime.toISOString();
    } catch {
      value = new Date(0).toISOString();
    }
  }
  dateCache.set(file, value);
  return value;
}

function collectDeps(file, seen = new Set()) {
  if (seen.has(file) || !existsSync(file)) return seen;
  seen.add(file);
  let source = '';
  try {
    source = readFileSync(file, 'utf8');
  } catch {
    return seen;
  }
  if (file.endsWith('.astro')) {
    const m = source.match(/^---[\s\S]*?---/);
    source = m ? m[0] : '';
  }
  const dir = path.dirname(file);
  const re = /\bimport\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const m of source.matchAll(re)) {
    const base = path.resolve(dir, m[1]);
    const candidates = [base, `${base}.astro`, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, path.join(base, 'index.ts'), path.join(base, 'index.js')];
    const found = candidates.find((c) => existsSync(c) && statSync(c).isFile());
    if (found && SOURCE_EXT.has(path.extname(found))) collectDeps(found, seen);
  }
  return seen;
}

function lastEditISO(file) {
  const deps = [...collectDeps(file)];
  return deps.map(fileDate).sort().at(-1) || fileDate(file);
}

const files = readdirSync(PAGES_DIR)
  .filter((f) => f.endsWith('.astro') && f !== '404.astro')
  .sort();

const now = Date.now();
const rows = files.map((f) => {
  const iso = lastEditISO(path.join(PAGES_DIR, f));
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000);
  const slug = f === 'index.astro' ? '/' : `/${f.replace(/\.astro$/, '')}/`;
  return { slug, days, date: iso.slice(0, 10) };
});

const stale = rows.filter((r) => r.days > THRESHOLD).sort((a, b) => b.days - a.days);

console.log(`### Свежесть страниц (порог ${THRESHOLD} дней)`);
console.log('');
if (!stale.length) {
  console.log(`Все ${rows.length} страниц обновлялись в пределах ${THRESHOLD} дней.`);
} else {
  console.log(`Требуют перепроверки фактов (${stale.length} из ${rows.length}):`);
  console.log('');
  for (const r of stale) {
    console.log(`- \`${r.slug}\` — ${r.days} дн. (последняя правка ${r.date})`);
  }
}
