import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { site, plans, facts, faqs } from '../data/site';

/**
 * Dev fallback for the client-side site search. In production builds the
 * searchIndexPlugin in astro.config.mjs overwrites /search-index.json with
 * entries extracted from the rendered HTML (exact dynamic facts, no template
 * code). This endpoint keeps `astro dev` working without a build step.
 */
const PAGES_DIR = path.join(path.resolve(fileURLToPath(new URL('../../', import.meta.url))), 'src', 'pages');

interface IndexEntry {
  url: string;
  title: string;
  heading: string;
  headings: string;
  text: string;
}

/** Remove JSX/Astro `{ ... }` expressions, including nested braces. */
function stripExpressions(input: string): string {
  let out = '';
  let depth = 0;
  let quote = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (depth === 0) {
      if (ch === '{') {
        depth = 1;
      } else {
        out += ch;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        i++;
      } else if (ch === quote) {
        quote = '';
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') depth--;
  }
  return out;
}

function stripTags(html: string): string {
  return stripExpressions(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
  )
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
