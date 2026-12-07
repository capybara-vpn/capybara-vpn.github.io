#!/usr/bin/env node
/**
 * Отчёт свежести страниц для CI (GITHUB_STEP_SUMMARY).
 *
 * Показывает страницы, которые не правились дольше порога (по умолчанию
 * 30 дней, --days N меняет порог): динамические темы — белые списки,
 * сравнение сервисов, статус локаций — протухают незаметно, а этот отчёт
 * раз в деплой напоминает, что пора перепроверить факты, а не дату.
 */
import { execSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES_DIR = path.join(ROOT, 'src', 'pages');

const args = process.argv.slice(2);
const daysIdx = args.indexOf('--days');
const THRESHOLD = daysIdx >= 0 ? Number(args[daysIdx + 1]) || 30 : 30;

function lastEditISO(file) {
  try {
    const out = execSync(`git log -1 --format=%cI -- "${file}"`, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (out) return out;
  } catch {
    /* shallow clone or no git — fall through to mtime */
  }
  try {
    return statSync(file).mtime.toISOString();
  } catch {
    return new Date(0).toISOString();
  }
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
