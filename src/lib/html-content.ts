/**
 * Build-time HTML -> Markdown / plain-text helpers (parse5 is already a
 * transitive Astro dependency, listed explicitly in devDependencies).
 * Used by the llms-full plugin and the search index generator so both are
 * derived from the rendered HTML instead of brittle regexes over .astro source.
 */
import { parse, parseFragment } from 'parse5';

interface HtmlNode {
  nodeName: string;
  tagName?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: HtmlNode[];
  value?: string;
}

interface Ctx {
  siteUrl: string;
  omitH1: boolean;
  h1Skipped: boolean;
}

const SKIP_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'svg',
  'template',
  'button',
  'select',
  'option',
  'textarea',
  'form',
  'input',
  'canvas',
  'iframe',
  'dialog',
]);

const BLOCK_TAGS = new Set([
  'div',
  'section',
  'article',
  'header',
  'footer',
  'aside',
  'figure',
  'details',
  'summary',
  'main',
  'nav',
  'dl',
  'dt',
  'dd',
]);

function attr(node: HtmlNode, name: string): string {
  return node.attrs?.find((a) => a.name === name)?.value ?? '';
}

function hasClass(node: HtmlNode, token: string): boolean {
  return attr(node, 'class').split(/\s+/).includes(token);
}

function shouldSkip(node: HtmlNode): boolean {
  const tag = node.tagName ?? '';
  if (SKIP_TAGS.has(tag)) return true;
  if (attr(node, 'aria-hidden') === 'true') return true;
  if (attr(node, 'data-md-skip') !== '') return true;
  if (attr(node, 'hidden') !== '') return true;
  if (hasClass(node, 'sr-only')) return true;
  if (hasClass(node, 'table-hint')) return true;
  const id = attr(node, 'id');
  if (['guide-toc', 'share-btn', 'to-top', 'cursor-glow', 'header-search', 'search-results-wrap', 'wl-result'].includes(id)) {
    return true;
  }
  if (tag === 'nav' && attr(node, 'aria-label').toLowerCase().includes('хлебные крошки')) return true;
  return false;
}

function children(node: HtmlNode): HtmlNode[] {
  return node.childNodes ?? [];
}

function find(node: HtmlNode, predicate: (n: HtmlNode) => boolean): HtmlNode | null {
  if (predicate(node)) return node;
  for (const c of children(node)) {
    const found = find(c, predicate);
    if (found) return found;
  }
  return null;
}

function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function absUrl(href: string, siteUrl: string): string {
  if (!href) return '';
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;
  if (href.startsWith('//')) return `https:${href}`;
  if (href.startsWith('/')) return `${siteUrl.replace(/\/$/, '')}${href}`;
  return href;
}

function inlineText(node: HtmlNode, ctx: Ctx): string {
  if (node.nodeName === '#text') return node.value ?? '';
  if (!node.tagName) return '';
  if (shouldSkip(node)) return '';
  const tag = node.tagName;
  const inner = children(node).map((c) => inlineText(c, ctx)).join('');
  switch (tag) {
    case 'br':
      return ' ';
    case 'a': {
      const href = attr(node, 'href');
      const text = collapse(inner);
      if (!href || !text) return inner;
      return `[${text.replace(/\]/g, '\\]')}](${absUrl(href, ctx.siteUrl)})`;
    }
    case 'strong':
    case 'b': {
      const text = collapse(inner);
      return text ? `**${text}**` : '';
    }
    case 'em':
    case 'i': {
      const text = collapse(inner);
      return text ? `*${text}*` : '';
    }
    case 'code':
      return `\`${inner.trim()}\``;
    case 'img': {
      const alt = collapse(attr(node, 'alt'));
      const src = attr(node, 'src');
      if (!alt || !src) return '';
      return `![${alt}](${absUrl(src, ctx.siteUrl)})`;
    }
    case 'span':
    case 'small':
    case 'abbr':
    case 'time':
    case 'sup':
    case 'sub':
    case 'u':
    case 'mark':
      return inner;
    default:
      return inner;
  }
}

function renderList(node: HtmlNode, ordered: boolean, ctx: Ctx): string {
  const items: string[] = [];
  let index = 1;
  for (const li of children(node)) {
    if (li.tagName !== 'li') continue;
    let text = '';
    let nested = '';
    for (const c of children(li)) {
      if (c.tagName === 'ul' || c.tagName === 'ol') {
        nested += renderList(c, c.tagName === 'ol', ctx);
      } else if (c.tagName === 'p' || BLOCK_TAGS.has(c.tagName ?? '')) {
        text += ` ${inlineText(c, ctx)} `;
      } else {
        text += renderInline(c, ctx);
      }
    }
    const clean = collapse(text);
    const prefix = ordered ? `${index++}. ` : '- ';
    let item = `${prefix}${clean}`;
    if (nested.trim()) {
      item += '\n' + nested
        .trim()
        .split('\n')
        .map((line) => `  ${line}`)
        .join('\n');
    }
    items.push(item);
  }
  return `\n\n${items.join('\n')}\n\n`;
}

function renderTable(node: HtmlNode, ctx: Ctx): string {
  const rows: string[][] = [];
  const collect = (n: HtmlNode) => {
    for (const c of children(n)) {
      if (c.tagName === 'tr') {
        const cells = children(c)
          .filter((cell) => cell.tagName === 'th' || cell.tagName === 'td')
          .map((cell) => collapse(inlineText(cell, ctx)).replace(/\|/g, '\\|'));
        if (cells.length) rows.push(cells);
      } else {
        collect(c);
      }
    }
  };
  collect(node);
  if (!rows.length) return '';
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => [...r, ...Array(width - r.length).fill('')];
  const line = (r: string[]) => `| ${pad(r).join(' | ')} |`;
  const [head, ...body] = rows;
  const sep = `| ${Array(width).fill('---').join(' | ')} |`;
  return `\n\n${[line(head), sep, ...body.map(line)].join('\n')}\n\n`;
}

function renderInline(node: HtmlNode, ctx: Ctx): string {
  return inlineText(node, ctx);
}

function renderBlock(node: HtmlNode, ctx: Ctx): string {
  if (node.nodeName === '#text') return (node.value ?? '').replace(/\s+/g, ' ');
  if (!node.tagName) return '';
  if (shouldSkip(node)) return '';
  const tag = node.tagName;
  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    if (level === 1) {
      if (ctx.omitH1) return '';
      if (ctx.h1Skipped) return '';
      ctx.h1Skipped = true;
    }
    const text = collapse(inlineText(node, ctx));
    return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : '';
  }
  switch (tag) {
    case 'p': {
      const text = collapse(inlineText(node, ctx));
      return text ? `\n\n${text}\n\n` : '';
    }
    case 'ul':
      return renderList(node, false, ctx);
    case 'ol':
      return renderList(node, true, ctx);
    case 'table':
      return renderTable(node, ctx);
    case 'blockquote': {
      const inner = children(node).map((c) => renderBlock(c, ctx)).join('');
      const lines = inner
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.length);
      if (!lines.length) return '';
      return `\n\n${lines.map((l) => `> ${l}`).join('\n')}\n\n`;
    }
    case 'hr':
      return '\n\n---\n\n';
    case 'br':
      return '\n';
    case 'a':
    case 'strong':
    case 'b':
    case 'em':
    case 'i':
    case 'code':
    case 'span':
    case 'img':
    case 'small':
    case 'time':
    case 'sup':
    case 'sub':
      return renderInline(node, ctx);
    case 'dt': {
      const text = collapse(inlineText(node, ctx));
      return text ? `\n**${text}**: ` : '';
    }
    case 'dd': {
      const text = collapse(inlineText(node, ctx));
      return text ? `${text}\n` : '';
    }
    case 'summary': {
      const inner = children(node).map((c) => renderBlock(c, ctx)).join('');
      return `\n${inner.trim()}\n`;
    }
    case 'li':
      return `\n- ${collapse(inlineText(node, ctx))}\n`;
    default: {
      if (BLOCK_TAGS.has(tag)) {
        const inner = children(node).map((c) => renderBlock(c, ctx)).join('');
        return inner.trim() ? `\n\n${inner}\n\n` : '';
      }
      return children(node).map((c) => renderBlock(c, ctx)).join('');
    }
  }
}

/** Strip hidden/decorative markup and convert the rendered page HTML to Markdown. */
export function htmlToMarkdown(
  html: string,
  options: { siteUrl?: string; omitH1?: boolean } = {}
): string {
  const ctx: Ctx = {
    siteUrl: options.siteUrl ?? 'https://capybaravpn.top',
    omitH1: options.omitH1 ?? false,
    h1Skipped: false,
  };
  const fragment = parseFragment(html) as unknown as HtmlNode;
  const main = find(fragment, (n) => n.tagName === 'main') ?? fragment;
  const raw = children(main).map((c) => renderBlock(c, ctx)).join('');
  return raw
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Convert an HTML document into plain visible text + headings for site search. */
export function extractSearchEntry(
  html: string,
  url: string
): { url: string; title: string; heading: string; headings: string; text: string } {
  const doc = parse(html) as unknown as HtmlNode;
  const title = collapse(
    find(doc, (n) => n.tagName === 'title') ? textOf(find(doc, (n) => n.tagName === 'title')!) : ''
  );
  const main = find(doc, (n) => n.tagName === 'main') ?? doc;
  const headingNodes = find(doc, (n) => n.tagName === 'h1');
  const heading = headingNodes ? collapse(textOf(headingNodes)) : '';
  const headingTexts: string[] = [];
  const collectHeadings = (n: HtmlNode) => {
    if (n.tagName === 'h2' || n.tagName === 'h3') {
      if (!shouldSkip(n)) {
        const t = collapse(textOf(n));
        if (t) headingTexts.push(t);
      }
      return;
    }
    for (const c of children(n)) collectHeadings(c);
  };
  collectHeadings(main);
  const text = collapse(textOf(main, true)).slice(0, 8000);
  return { url, title, heading, headings: headingTexts.join(' '), text };
}

function textOf(node: HtmlNode, skipChrome = false): string {
  if (node.nodeName === '#text') return node.value ?? '';
  if (!node.tagName) return '';
  if (shouldSkip(node)) return '';
  if (skipChrome && node.tagName === 'nav' && attr(node, 'aria-label').toLowerCase().includes('читайте также')) {
    return '';
  }
  return children(node)
    .map((c) => textOf(c, skipChrome))
    .join(' ');
}
