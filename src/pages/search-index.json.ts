import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { site, plans, facts, faqs } from '../data/site';

/**
 * Search index for the client-side site search (header button + "/" key).
 * Built from the page sources themselves in both dev and production builds:
 * title, description, H1, H2 headings and the visible body text of every
 * page. Served at /search-index.json and fetched lazily on first open.
 */
const PAGES_DIR = path.join(path.resolve(fileURLToPath(new URL('../../', import.meta.url))), 'src', 'pages');

interface IndexEntry {
  url: string;
  title: string;
  heading: string;
  headings: string;
  text: string;
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

function grab(src: string, pattern: RegExp): string {
  const m = src.match(pattern);
  return m ? m[1].trim() : '';
}

export async function GET() {
  const entries: IndexEntry[] = [];

  // Homepage has no consts in its source — compose from the shared data.
  entries.push({
    url: '/',
    title: site.seo.title,
    heading: 'Интернет — без лишней суеты',
    headings: 'Тарифы Возможности Как это работает Устройства Вопросы и честные ответы',
    text: [
      site.seo.description,
      `Протокол ${facts.protocol}, ${facts.locationsLabel}, ${facts.serversLabel}, каналы ${facts.speedNote}, безлимитный трафик, первый день бесплатно 10 ГБ без карты, поддержка в Telegram, платформы ${facts.platforms.join(', ')}.`,
      plans.map((p) => `${p.days} дней — ${p.price} ₽`).join('. '),
      faqs.map((f) => `${f.q} ${f.a}`).join(' '),
    ].join(' '),
  });

  if (existsSync(PAGES_DIR)) {
    for (const file of readdirSync(PAGES_DIR).filter((f) => f.endsWith('.astro')).sort()) {
      const slug = file.replace(/\.astro$/, '');
      if (slug === 'index' || slug === '404') continue;
      const src = readFileSync(path.join(PAGES_DIR, file), 'utf8');
      const frontmatter = src.split('---')[1] ?? '';
      const body = src.slice(src.indexOf('---', 3) + 3);
      const title =
        grab(frontmatter, /const title\s*=\s*'([^']+)'/) || grab(src, /title="([^"]+)"/);
      const description =
        grab(frontmatter, /const description\s*=\s*\n?\s*'([^']+)'/) ||
        grab(src, /description="([^"]+)"/);
      const heading = grab(src, /heading="([^"]+)"/) || title;
      const headings = [...body.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)]
        .map((m) => stripTags(m[1]))
        .join(' ');
      // FAQ text lives in frontmatter — include it so questions are findable.
      const faqText = [...frontmatter.matchAll(/q:\s*'([^']+)'[\s\S]*?a:\s*'([^']+)'/g)]
        .map((m) => `${m[1]} ${m[2]}`)
        .join(' ');
      entries.push({
        url: `/${slug}/`,
        title,
        heading,
        headings,
        text: `${description} ${stripTags(body)} ${faqText}`.replace(/\s+/g, ' ').trim(),
      });
    }
  }

  return new Response(JSON.stringify(entries), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
