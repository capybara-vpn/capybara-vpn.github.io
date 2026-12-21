import { site } from '../data/site';

/**
 * Generated at build time so the Sitemap URL always matches SITE_URL,
 * including project-subpath deploys (actions/configure-pages sets it).
 *
 * Nothing is blocked for anyone: search engines, AI assistants and any
 * other client may crawl the whole site. The .md mirrors and llms files are
 * not in the sitemap (see the sitemap filter in astro.config.mjs) and HTML
 * pages no longer advertise .md via rel=alternate; agents find the mirrors
 * through llms.txt. On GitLab Pages there is no way to set custom headers,
 * so /pricing.md, /llms.txt and the .md mirrors remain crawlable (known
 * regression vs. the old Gcore setup, owner decision 2026-12-21: monitor
 * GSC instead). Never add a robots.txt Disallow for them: GPTBot and
 * PerplexityBot honor Disallow and would stop reading the GEO layer.
 */
export async function GET() {
  const lines = [
    '# Everything on this site may be crawled. No exceptions.',
    '# Text mirrors of the pages: /llms.txt (summary), /llms-full.txt (full).',
    '# /pricing.md, /llms.txt and the .md mirrors stay crawlable on purpose',
    '# (GitLab Pages cannot set X-Robots-Tag headers): GPTBot and PerplexityBot',
    '# honor robots.txt Disallow and would stop reading the GEO layer,',
    '# so nothing is disallowed here. Monitor search indexes instead.',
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
