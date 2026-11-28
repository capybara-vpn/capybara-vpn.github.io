import { site } from '../data/site';

/**
 * Generated at build time so the Sitemap URL always matches SITE_URL,
 * including project-subpath deploys (actions/configure-pages sets it).
 *
 * Nothing is blocked for anyone: search engines, AI assistants and any
 * other client may crawl the whole site. The per-bot Disallow groups the
 * file used to carry (/*.md, /llms.txt, /llms-full.txt for classic search
 * bots) tripped "blocked by robots.txt" warnings in Bing Webmaster Tools,
 * so they are gone. The .md mirrors and the llms files are free to crawl;
 * the search index keeps them out by cleaner means than robots.txt:
 * they are not in the sitemap (see the sitemap filter in astro.config.mjs).
 *
 * The two most "page-like" text files, /pricing.md and /llms.txt, also get
 * `X-Robots-Tag: noindex` via a Cloudflare Transform Rule — GitHub Pages
 * cannot set custom headers (owner decision, 2026-11-28). It is a header,
 * not a robots.txt Disallow: GPTBot and PerplexityBot honor Disallow and
 * would stop reading the GEO layer. For the same reason the footer no
 * longer links to /pricing.md (40+ internal links made it the likeliest
 * text file to be indexed); the file itself stays up for AI agents.
 */
export async function GET() {
  const lines = [
    '# Everything on this site may be crawled. No exceptions.',
    '# Text mirrors of the pages: /llms.txt (summary), /llms-full.txt (full).',
    '# /pricing.md and /llms.txt carry X-Robots-Tag: noindex via a Cloudflare',
    '# transform rule (owner, 2026-11-28) — they stay crawlable for AI agents',
    '# but are kept out of the search index. No robots.txt Disallow: GPTBot',
    '# and PerplexityBot honor it and would stop reading the mirrors.',
    '',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${site.siteUrl}/sitemap-index.xml`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
