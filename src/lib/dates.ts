import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root (this file lives in src/lib/). */
const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const PAGES_DIR = path.join(ROOT, 'src', 'pages');

/**
 * The source file that renders the page at `canonicalPath`:
 * '/ios/' -> src/pages/ios.astro, '/' -> src/pages/index.astro.
 */
export function pageSource(canonicalPath: string): string | undefined {
  const slug = String(canonicalPath || '/').replace(/^\/+|\/+$/g, '');
  const file = path.join(PAGES_DIR, slug ? `${slug}.astro` : 'index.astro');
  return existsSync(file) ? file : undefined;
}

const SOURCE_EXT = new Set(['.astro', '.ts', '.tsx', '.js', '.mjs']);

/** Local source files imported by an .astro or .ts file (transitively). */
function collectDependencies(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file) || !existsSync(file)) return seen;
  seen.add(file);
  let source = '';
  try {
    source = readFileSync(file, 'utf8');
  } catch {
    return seen;
  }
  // For .astro only the frontmatter can import modules at build time.
  if (file.endsWith('.astro')) {
    const match = source.match(/^---[\s\S]*?---/);
    source = match ? match[0] : '';
  }
  const dir = path.dirname(file);
  const re = /\bimport\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  for (const m of source.matchAll(re)) {
    const spec = m[1];
    const base = path.resolve(dir, spec);
    const candidates = [
      base,
      `${base}.astro`,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.js`,
      `${base}.mjs`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.js'),
    ];
    const found = candidates.find((c) => existsSync(c) && statSync(c).isFile());
    if (!found) continue;
    if (!SOURCE_EXT.has(path.extname(found))) continue;
    collectDependencies(found, seen);
  }
  return seen;
}

const dateCache = new Map<string, string>();

const LASTMOD_MAP_PATH = path.join(ROOT, 'src', 'data', 'lastmod-map.json');

export interface LastmodEntry {
  hash: string;
  date: string;
}

/** Committed content-hash -> last-modified map, maintained at build time. */
export function readLastmodMap(): Record<string, LastmodEntry> {
  try {
    if (!existsSync(LASTMOD_MAP_PATH)) return {};
    const parsed = JSON.parse(readFileSync(LASTMOD_MAP_PATH, 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LastmodEntry>) : {};
  } catch {
    return {};
  }
}

export { LASTMOD_MAP_PATH };

/**
 * ISO timestamp of the last real change for a source file.
 * Uncommitted files use their mtime so local preview (and a fresh commit)
 * shows the real update date; committed files use the last git commit date.
 * Falls back to the file's mtime and then to the build time.
 */
export function lastCommitISO(file: string): string {
  const cached = dateCache.get(file);
  if (cached) return cached;
  let value = '';
  try {
    const dirty = execFileSync('git', ['status', '--porcelain', '--', file], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (dirty) {
      value = statSync(file).mtime.toISOString();
    }
  } catch {
    /* not a git repo or git unavailable — fall through */
  }
  if (!value) {
    try {
      value = execSync(`git log -1 --format=%cI -- "${file}"`, {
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
      value = new Date().toISOString();
    }
  }
  dateCache.set(file, value);
  return value;
}

/**
 * Full ISO timestamp of the last content change that affects a page: its own
 * source plus content dependencies in src/data and src/lib (so a price change
 * in site.ts updates dateModified and sitemap lastmod). Presentation-only
 * modules (components, layouts, styles, scripts) are excluded — a CSS or
 * chrome tweak must not stamp every page as freshly updated.
 */
export function lastModifiedISO(canonicalPath: string): string {
  const mapped = readLastmodMap()[canonicalPath];
  if (mapped?.date) return mapped.date;
  const file = pageSource(canonicalPath);
  if (!file) return new Date().toISOString();
  const isContent = (f: string) =>
    f === file || f.includes(`${path.sep}src${path.sep}data${path.sep}`) || f.includes(`${path.sep}src${path.sep}lib${path.sep}`);
  const deps = [...collectDependencies(file)].filter(isContent);
  const dates = deps
    .map((f) => lastCommitISO(f))
    .filter(Boolean)
    .sort();
  return dates[dates.length - 1] || lastCommitISO(file);
}

/**
 * The day the page was last changed, as YYYY-MM-DD.
 * Used for dateModified and for the visible "Обновлено" line, so the date
 * on the page always matches the last real edit instead of a manual stamp.
 */
export function lastModifiedDate(canonicalPath: string): string {
  return lastModifiedISO(canonicalPath).slice(0, 10);
}

/** Same date, written for people: "21 октября 2026". */
export function formatRuDate(iso: string): string {
  const months = [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ];
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  const month = months[Number(mo) - 1] ?? mo;
  return `${Number(d)} ${month} ${y}`;
}
