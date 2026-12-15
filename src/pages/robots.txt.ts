import { site } from '../data/site';

/**
 * Generated at build time so the Sitemap URL always matches SITE_URL,
 * including project-subpath deploys (actions/configure-pages sets it).
 *
 * Nothing is blocked for anyone: search engines, AI assistants and any
 * other client may crawl the whole site. The .md mirrors and llms files are
 * not in the sitemap (see the sitemap filter in astro.config.mjs) and HTML
 * pages no longer advertise .md via rel=alternate; agents find the mirrors
 * through llms.txt. /pricing.md and /llms.txt are intended to get
 * `X-Robots-Tag: noindex` at the hosting/CDN layer (GitHub Pages cannot set
 * custom headers); until that is configured they remain crawlable, so never
 * add a robots.txt Disallow: GPTBot and PerplexityBot honor Disallow and
 * would stop reading the GEO layer.
 */
export async function GET() {
  const lines = [
    '# Everything on this site may be crawled. No exceptions.',
    '# Text mirrors of the pages: /llms.txt (summary), /llms-full.txt (full).',
    '# /pricing.md and /llms.txt are kept out of search indexes by an',
    '# X-Robots-Tag: noindex header at the hosting/CDN layer, not by Disallow —',
    '# GPTBot and PerplexityBot honor robots.txt Disallow and would stop reading',
    '# the GEO layer. No robots.txt Disallow here.',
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
