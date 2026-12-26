import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import {
  formatRuDate,
  LASTMOD_MAP_PATH,
  lastCommitISO,
  lastModifiedISO,
  pageSource,
  readLastmodMap,
} from './src/lib/dates.ts';
import { facts, plans } from './src/data/site.ts';
import { extractSearchEntry, htmlToMarkdown } from './src/lib/html-content.ts';

// Deployment: single source is SITE_URL (origin + optional base path).
// Production is the custom domain: SITE_URL=https://capybaravpn.xyz
// (+ ASTRO_BASE=/, workflow sets both automatically via actions/configure-pages).
// Local default below matches the production root URL.
const FULL = (process.env.SITE_URL ?? 'https://capybaravpn.xyz').replace(
  /\/$/,
  ''
);
const SITE_ORIGIN = new URL(FULL).origin;
const URL_PATH = new URL(FULL).pathname.replace(/\/$/, '');
const BASE = process.env.ASTRO_BASE ?? (URL_PATH ? `${URL_PATH}/` : '/');

/**
 * Last real change per page, including local imports (data, layouts,
 * components) so sitemap <lastmod> and visible "Обновлено" stay honest when
 * prices or shared copy change. Also strips the deployment base path before
 * resolving src/pages/<slug>.astro so subpath builds keep their lastmod.
 */
function lastmodFor(pathname) {
  let clean = pathname;
  if (BASE !== '/') {
    if (clean.startsWith(BASE)) clean = `/${clean.slice(BASE.length)}`;
    else if (clean === BASE.replace(/\/$/, '')) clean = '/';
  }
  const file = pageSource(clean);
  if (!file) return undefined;
  return lastModifiedISO(clean);
}

/**
 * llms-full.txt + per-page .md mirrors, built from the rendered HTML so they
 * stay in sync with the site by construction. The converter (parse5) strips
 * chrome/aria-hidden/buttons and emits clean Markdown with one H1 per mirror.
 */
const LLMS_PAGES = [
  ['index.html', 'Главная'],
  ['tarify/index.html', 'Тарифы подробно'],
  ['vless/index.html', 'Что такое VLESS'],
  ['chto-takoe-vpn/index.html', 'Что такое VPN'],
  ['probny-den/index.html', 'Бесплатный день'],
  ['oplata/index.html', 'Как оплатить'],
  ['ios/index.html', 'Настройка на iOS'],
  ['android/index.html', 'Настройка на Android'],
  ['windows/index.html', 'Настройка на Windows'],
  ['macos/index.html', 'Настройка на macOS'],
  ['linux/index.html', 'Настройка на Linux'],
  ['tv/index.html', 'Настройка на TV'],
  ['router/index.html', 'VPN на роутере'],
  ['bezopasnost-vpn/index.html', 'Безопасность и приватность'],
  ['kak-vybrat-lokaciyu/index.html', 'Как выбрать локацию'],
  ['proverka-skorosti/index.html', 'Как проверить скорость'],
  ['dlya-novichkov/index.html', 'Первый раз с VPN'],
  ['ne-rabotaet/index.html', 'Если не работает'],
  ['neskolko-ustroystv/index.html', 'Несколько устройств'],
  ['telegram-ili-brauzer/index.html', 'Telegram или браузер'],
  ['official/index.html', 'Официальный сайт'],
  ['belye-spiski/index.html', 'Белые списки операторов'],
  ['belye-spiski-mts/index.html', 'Белые списки МТС'],
  ['belye-spiski-megafon/index.html', 'Белые списки МегаФон'],
  ['belye-spiski-bilajn/index.html', 'Белые списки Билайн'],
  ['belye-spiski-t2/index.html', 'Белые списки Т2'],
  ['oferta/index.html', 'Условия оказания услуг'],
  ['refund/index.html', 'Возврат средств'],
  ['privacy/index.html', 'Политика обработки данных'],
  ['contacts/index.html', 'Контакты'],
  ['status/index.html', 'Локации и серверы'],
  ['vpn-dlya-youtube/index.html', 'VPN для YouTube'],
  ['vpn-dlya-instagram/index.html', 'VPN для Instagram'],
  ['vpn-dlya-raboty/index.html', 'VPN для работы'],
  ['vpn-dlya-igr/index.html', 'VPN для игр'],
  ['kak-vybrat-vpn/index.html', 'Как выбрать VPN'],
  ['besplatny-vpn/index.html', 'Бесплатный VPN'],
  ['sravnenie/index.html', 'Сравнение VPN-сервисов'],
  ['fakty/index.html', 'Capybara VPN в цифрах'],
  ['vpn-bez-registracii/index.html', 'VPN без регистрации'],
  ['kak-vklyuchit-vpn-na-telefone/index.html', 'VPN на телефоне'],
  ['vpn-dlya-windows-11/index.html', 'VPN на Windows 11'],
  ['happ/index.html', 'Capybara VPN в Happ'],
  ['happ-podpiska/index.html', 'Happ VPN: подписка и ключ'],
  ['skachat/index.html', 'Скачать VPN'],
  ['vpn-dlya-telegram/index.html', 'VPN для Telegram'],
  ['capybara-vs-amnezia/index.html', 'Capybara vs Amnezia'],
  ['belye-spiski-yota/index.html', 'Белые списки Yota'],
];

const priceLine = plans.map((p) => `${p.days} дней — ${p.price} ₽`).join(', ');

function llmsFullPlugin() {
  return {
    name: 'llms-full-txt',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { readFile, writeFile } = await import('node:fs/promises');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const outDir = fileURLToPath(dir);
        const chunks = [
          '# Capybara VPN — полный текст сайта',
          '',
          `> Capybara VPN — VPN-сервис: ${facts.protocol}, ${facts.locations} локаций, ${facts.servers} серверов, каналы до ${facts.speed}.`,
          `> Тарифы: ${priceLine}. Первый день бесплатно (10 ГБ).`,
          '',
          `Официальный сайт: [capybaravpn.xyz](${FULL}/)`,
          `Краткая сводка: [llms.txt](${FULL}/llms.txt)`,
          `Тарифы: [30, 90, 180 и 360 дней](${FULL}/tarify.md)`,
          `Подключение: [браузер](${FULL}/telegram-ili-brauzer.md), [iOS](${FULL}/ios.md), [Android](${FULL}/android.md), [Windows](${FULL}/windows.md), [macOS](${FULL}/macos.md), [Linux](${FULL}/linux.md), [TV](${FULL}/tv.md), [роутер](${FULL}/router.md)`,
          '',
        ];
        for (const [file, title] of LLMS_PAGES) {
          try {
            const html = await readFile(path.join(outDir, file), 'utf8');
            const rawMd = htmlToMarkdown(html, { siteUrl: FULL });
            if (!rawMd) continue;
            // Put the page's single H1 first; never prepend a second one.
            const h1 = rawMd.match(/^# .+$/m);
            let mirror;
            if (h1) {
              const rest = rawMd.replace(h1[0], '').trim();
              mirror = rest ? `${h1[0]}\n\n${rest}` : h1[0];
            } else {
              mirror = `# ${title}\n\n${rawMd}`;
            }
            // /ios/ -> /ios.md, / -> /index.md
            const slug = file.replace(/index\.html$/, '').replace(/\/$/, '');
            const mdName = slug ? `${slug}.md` : 'index.md';
            await writeFile(path.join(outDir, mdName), `${mirror}\n`, 'utf8');
            const llmsBody = htmlToMarkdown(html, { siteUrl: FULL, omitH1: true });
            chunks.push(
              `\n---\n\n## ${title}\n`,
              `Источник: [${title}](${FULL}/${mdName})\n`,
              llmsBody,
              ''
            );
          } catch (e) {
            logger.warn(`llms-full: ${file}: ${e && e.message ? e.message : e}`);
          }
        }
        await writeFile(path.join(outDir, 'llms-full.txt'), chunks.join('\n'), 'utf8');
        logger.info('llms-full.txt готов');
      },
    },
  };
}

/**
 * Content-hash lastmod: date changes only when a page's rendered <main>
 * changes, not when shared header/footer/styles are touched. The map lives in
 * src/data/lastmod-map.json and is committed after the first build.
 */
function contentHashLastmodPlugin() {
  return {
    name: 'content-hash-lastmod',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { readFile, writeFile, readdir } = await import('node:fs/promises');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const { createHash } = await import('node:crypto');
        const outDir = fileURLToPath(dir);
        const oldMap = readLastmodMap();
        const nextMap = { ...oldMap };
        const seen = new Set();
        let changed = false;
        const now = new Date().toISOString();
        // One canonical day for both JSON-LD/visible date and sitemap:
        // midnight UTC of the page's local date, so sitemap serialization
        // cannot shift it to the previous day.
        const dateOnly = (iso) => `${String(iso).slice(0, 10)}T00:00:00.000Z`;

        const walk = async (d) => {
          const result = [];
          for (const entry of await readdir(d, { withFileTypes: true })) {
            const p = path.join(d, entry.name);
            if (entry.isDirectory()) result.push(...(await walk(p)));
            else if (entry.name === 'index.html') result.push(p);
          }
          return result;
        };

        const files = await walk(outDir);
        for (const file of files) {
          const rel = path.relative(outDir, file).replace(/\\/g, '/');
          if (rel.startsWith('go/') || rel.startsWith('404/')) continue;
          const url = rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, '');
          seen.add(url);
          const html = await readFile(file, 'utf8');
          const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
          if (!main) continue;
          const entry = oldMap[url];
          const source = pageSource(url);
          const renderedIso = entry?.date || lastModifiedISO(url);
          const renderedDay = renderedIso.slice(0, 10);
          const normalizedMain = main[1]
            .replace(/<script\b[\s\S]*?<\/script>/gi, '')
            .replace(/<time\b[^>]*>[\s\S]*?<\/time>/gi, '<time></time>')
            .replace(/\sdata-astro-cid-[a-z0-9]+(?:="[^"]*")?/gi, '');
          const hash = createHash('sha1').update(normalizedMain).digest('hex');
          let date;
          if (entry && entry.hash === hash && entry.date) {
            date = dateOnly(entry.date);
          } else if (!entry) {
            // First run: seed from the page's own source commit, not from shared files.
            date = dateOnly(source ? lastCommitISO(source) : now);
          } else {
            date = dateOnly(now);
          }
          if (!entry || entry.hash !== hash || entry.date !== date) {
            nextMap[url] = { hash, date };
            changed = true;
          }
          const newDay = date.slice(0, 10);
          const oldDay = renderedDay;
          if (newDay !== oldDay) {
            const updated = html
              .replace(/"dateModified":"[^"]*"/g, `"dateModified":"${newDay}"`)
              .replace(/(property="article:modified_time" content=")[^"]*(")/g, `$1${newDay}$2`)
              .replace(/<time\b[^>]*>[\s\S]*?<\/time>/gi, `<time datetime="${newDay}">${formatRuDate(newDay)}</time>`);
            if (updated !== html) await writeFile(file, updated, 'utf8');
          }
        }

        for (const key of Object.keys(nextMap)) {
          if (!seen.has(key)) {
            delete nextMap[key];
            changed = true;
          }
        }
        if (changed) {
          const sorted = Object.fromEntries(
            Object.keys(nextMap)
              .sort()
              .map((k) => [k, nextMap[k]])
          );
          await writeFile(LASTMOD_MAP_PATH, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
          logger.info(`lastmod-map: ${Object.keys(sorted).length} страниц`);
        }
      },
    },
  };
}

/**
 * Build the client search index from the rendered pages (not .astro source),
 * so dynamic facts/lists are present and no template code leaks into snippets.
 */
function searchIndexPlugin() {
  return {
    name: 'search-index',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const { readFile, readdir, writeFile } = await import('node:fs/promises');
        const path = await import('node:path');
        const { fileURLToPath } = await import('node:url');
        const outDir = fileURLToPath(dir);
        const walk = async (d) => {
          const result = [];
          for (const entry of await readdir(d, { withFileTypes: true })) {
            const p = path.join(d, entry.name);
            if (entry.isDirectory()) result.push(...(await walk(p)));
            else if (entry.name === 'index.html') result.push(p);
          }
          return result;
        };
        const files = await walk(outDir);
        const entries = [];
        for (const file of files) {
          const rel = path.relative(outDir, file).replace(/\\/g, '/');
          if (rel.startsWith('go/')) continue; // internal CTA redirects, not content
          const url = '/' + rel.replace(/index\.html$/, '');
          try {
            const html = await readFile(file, 'utf8');
            const entry = extractSearchEntry(html, url);
            if (!entry.title && !entry.heading) continue;
            entries.push(entry);
          } catch (e) {
            logger.warn(`search-index: ${rel}: ${e && e.message ? e.message : e}`);
          }
        }
        entries.sort((a, b) => a.url.localeCompare(b.url));
        await writeFile(path.join(outDir, 'search-index.json'), JSON.stringify(entries), 'utf8');
        logger.info(`search-index.json: ${entries.length} страниц`);
      },
    },
  };
}

export default defineConfig({
  output: 'static',
  site: SITE_ORIGIN,
  base: BASE,
  trailingSlash: 'always',
  // External hashed CSS (cached across all 46 pages) instead of re-downloading
  // ~14 KB gzip of inline CSS with every HTML page; small bits may inline.
  build: {
    inlineStylesheets: 'auto',
  },
  integrations: [
    contentHashLastmodPlugin(),
    sitemap({
      // Text endpoints are not pages, /404 must never be indexed — keep them out.
      filter: (page) =>
        !page.endsWith('.txt') &&
        !page.endsWith('.md') &&
        !page.endsWith('.json') &&
        !page.includes('/404') &&
        !page.includes('/go/'),
      serialize: (item) => {
        const url = item.url.endsWith('/') ? item.url : `${item.url}/`;
        const { pathname } = new URL(url);
        return {
          ...item,
          url,
          lastmod: lastmodFor(pathname),
        };
      },
    }),
    llmsFullPlugin(),
    searchIndexPlugin(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
