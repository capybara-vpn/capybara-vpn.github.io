/**
 * Lightweight client behaviour: theme, header, mobile menu, card spotlights,
 * reveals, reading progress, analytics (consent-aware), mobile CTA visibility,
 * cursor glow, FAQ tracking.
 * No framework, no animation libraries: entrance motion is CSS + IntersectionObserver.
 */
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- theme (light / dark) ----------
   The boot script in <head> has already set html[data-theme] before first
   paint (system default unless the visitor chose one). This only reacts to
   the toggle and remembers the choice. */
{
  const root = document.documentElement;
  const meta = document.getElementById('meta-theme-color');
  const CHROME: Record<'light' | 'dark', string> = { light: '#f7f5f1', dark: '#151b20' };
  const set = (t: 'light' | 'dark') => {
    root.dataset.theme = t;
    // Keep the browser chrome bar in sync with the active theme.
    if (meta) meta.setAttribute('content', CHROME[t]);
    try {
      localStorage.setItem('capybara-theme', t);
    } catch {
      /* noop */
    }
  };
  // Two toggle buttons exist: one in the header (640px+) and one in the
  // mobile menu sheet (below 640px search/theme live there instead).
  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      set(root.dataset.theme === 'dark' ? 'light' : 'dark');
      track('theme_toggle', { to: root.dataset.theme || '?' });
      trackYm('theme_toggle', { to: root.dataset.theme || '?' });
    });
  });
}

/* ---------- mobile menu sheet ---------- */
{
  const menu = document.getElementById('mobile-menu');
  const btn = document.getElementById('menu-btn');
  const open = (v: boolean) => {
    menu?.classList.toggle('open', v);
    document.documentElement.classList.toggle('menu-open', v);
    btn?.setAttribute('aria-expanded', String(v));
    if (v) menu?.querySelector<HTMLElement>('a')?.focus();
  };
  btn?.addEventListener('click', () => open(!menu?.classList.contains('open')));
  menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => open(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu?.classList.contains('open')) {
      open(false);
      btn?.focus();
      return;
    }
    // Focus trap while the sheet is open: Tab cycles inside the menu.
    if (e.key === 'Tab' && menu?.classList.contains('open')) {
      const items = [...menu.querySelectorAll<HTMLElement>('a[href], button')].filter(
        (el) => el.offsetParent !== null
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function track(name: string, params: Record<string, string> = {}) {
  try {
    if (typeof (window as unknown as { gtag?: unknown }).gtag === 'function') {
      (window as unknown as { gtag: (...a: unknown[]) => void }).gtag('event', name, params);
    }
  } catch {
    /* noop */
  }
}

/** Same events for Yandex Metrika (no-op until the counter is loaded). */
function trackYm(name: string, params: Record<string, string> = {}) {
  try {
    const ym = (window as unknown as { ym?: (...a: unknown[]) => void }).ym;
    const id = document.documentElement.dataset.ymId;
    if (typeof ym === 'function' && id) ym(id, 'event', name, params);
  } catch {
    /* noop */
  }
}

/* ---------- site search (header button, "/" or Ctrl/Cmd+K) ---------- */
{
  interface SearchEntry {
    url: string;
    title: string;
    heading: string;
    headings: string;
    text: string;
  }
  const searchWrap = document.getElementById('header-search');
  const resultsWrap = document.getElementById('search-results-wrap');
  const input = document.getElementById('search-input') as HTMLInputElement | null;
  const results = document.getElementById('search-results');
  const openBtn = document.getElementById('search-open');
  const basePath = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  let entries: SearchEntry[] | null = null;
  let trackedOpen = false;

  async function loadIndex(): Promise<SearchEntry[]> {
    if (entries) return entries;
    const res = await fetch(`${basePath}/search-index.json`);
    entries = (await res.json()) as SearchEntry[];
    return entries;
  }

  function snippet(text: string, tokens: string[]): string {
    const lower = text.toLowerCase();
    let idx = -1;
    for (const tok of tokens) {
      const i = lower.indexOf(tok);
      if (i >= 0 && (idx < 0 || i < idx)) idx = i;
    }
    if (idx < 0) return text.slice(0, 160);
    const start = Math.max(0, idx - 60);
    return `${start > 0 ? '…' : ''}${text.slice(start, start + 180)}…`;
  }

  async function render(query: string) {
    if (!results) return;
    const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
    results.innerHTML = '';
    if (!tokens.length) {
      resultsWrap?.classList.add('hidden');
      return;
    }
    const data = await loadIndex();
    const scored = data
      .map((e) => {
        const title = e.title.toLowerCase();
        const heading = e.heading.toLowerCase();
        const heads = e.headings.toLowerCase();
        const text = e.text.toLowerCase();
        let score = 0;
        for (const tok of tokens) {
          if (title.includes(tok)) score += 12;
          if (heading.includes(tok)) score += 6;
          if (heads.includes(tok)) score += 4;
          score += Math.min(text.split(tok).length - 1, 10);
        }
        return { e, score };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
    resultsWrap?.classList.remove('hidden');
    if (!scored.length) {
      const li = document.createElement('li');
      li.className = 'px-3 py-2 text-[13.5px] text-ink-3';
      li.textContent = 'Ничего не нашлось. Попробуйте другие слова — например, название устройства или «белые списки».';
      results.appendChild(li);
      return;
    }
    for (const { e } of scored) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `${basePath}${e.url}`;
      a.className = 'block rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2';
      const titleEl = document.createElement('span');
      titleEl.className = 'block text-[14.5px] font-semibold text-ink';
      titleEl.textContent = e.heading || e.title;
      const snip = document.createElement('span');
      snip.className = 'mt-0.5 line-clamp-2 block text-[13px] leading-relaxed text-ink-2';
      snip.textContent = snippet(e.text, tokens);
      a.appendChild(titleEl);
      a.appendChild(snip);
      li.appendChild(a);
      results.appendChild(li);
    }
  }

  function setOpen(v: boolean) {
    if (!searchWrap || !input) return;
    searchWrap.classList.toggle('hidden', !v);
    searchWrap.classList.toggle('flex', v);
    document.documentElement.classList.toggle('search-open', v);
    if (v) {
      if (!trackedOpen) {
        trackedOpen = true;
        track('search_open', {});
        trackYm('search_open', {});
      }
      input.value = '';
      results && (results.innerHTML = '');
      resultsWrap?.classList.add('hidden');
      input.focus();
    } else {
      resultsWrap?.classList.add('hidden');
      openBtn?.focus();
    }
  }

  openBtn?.addEventListener('click', () => setOpen(true));
  // Mobile-menu entry point (header search button is hidden below 640px):
  // close the sheet first, then expand the search in the pill.
  document.getElementById('search-open-mobile')?.addEventListener('click', () => {
    document.documentElement.classList.remove('menu-open');
    document.getElementById('mobile-menu')?.classList.remove('open');
    document.getElementById('menu-btn')?.setAttribute('aria-expanded', 'false');
    setOpen(true);
  });
  document.getElementById('search-close')?.addEventListener('click', () => setOpen(false));
  input?.addEventListener('input', () => {
    void render(input.value);
  });
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      track('search_used', { query: input.value.trim().slice(0, 40) });
      trackYm('search_used', { query: input.value.trim().slice(0, 40) });
      const first = results?.querySelector<HTMLAnchorElement>('a');
      if (first) window.location.href = first.href;
    }
  });
  results?.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    let path = a.href;
    try {
      path = new URL(a.href).pathname;
    } catch {
      /* keep raw href */
    }
    track('search_result_click', { url: path });
    trackYm('search_result_click', { url: path });
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const isOpen = searchWrap && !searchWrap.classList.contains('hidden');
    if (e.key === 'Escape' && isOpen) {
      setOpen(false);
      return;
    }
    if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      setOpen(true);
    }
  });
}

/* ---------- header ---------- */
const header = document.getElementById('site-header');
const onScrollHeader = () => {
  header?.classList.toggle('is-scrolled', window.scrollY > 12);
};
onScrollHeader();
{
  // rAF-throttled: at most one header update per frame.
  let headerRaf = 0;
  window.addEventListener(
    'scroll',
    () => {
      if (headerRaf) return;
      headerRaf = requestAnimationFrame(() => {
        headerRaf = 0;
        onScrollHeader();
      });
    },
    { passive: true }
  );
}

/* ---------- reveal on scroll ----------
   The observer itself is set up by the inline script in BaseLayout's head:
   it must not wait for this module to arrive, or the sections below the
   fold stay invisible on a slow connection. */
if (reduced || !('IntersectionObserver' in window)) {
  document.querySelectorAll<HTMLElement>('.reveal').forEach((el) => el.classList.add('is-visible'));
}

/* ---------- animated price numbers (subtle count-up, once) ---------- */
{
  const nums = document.querySelectorAll<HTMLElement>('[data-count]');
  if (!reduced && 'IntersectionObserver' in window) {
    const nio = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          nio.unobserve(el);
          const target = Number(el.dataset.count || '0');
          const t0 = performance.now();
          const dur = 900;
          const step = (t: number) => {
            const k = Math.min(1, (t - t0) / dur);
            const eased = 1 - Math.pow(1 - k, 3);
            // digits only: the currency sign is a separate styled node
            el.textContent = `${Math.round(target * eased).toLocaleString('ru-RU')}`;
            if (k < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      },
      { threshold: 0.4 }
    );
    nums.forEach((n) => nio.observe(n));
  }
}

/* ---------- CTA click tracking (never blocks navigation) ---------- */
document.querySelectorAll<HTMLAnchorElement>('a[data-cta]').forEach((a) => {
  a.addEventListener('click', () => {
    track('cta_click', {
      placement: a.dataset.placement || 'unknown',
      destination: a.dataset.destination || 'unknown',
      ...(a.dataset.tariff ? { tariff: a.dataset.tariff } : {}),
    });
    // alias events required by spec
    const alias = `${a.dataset.placement || 'x'}_${a.dataset.destination || 'y'}_click`;
    track(alias, { ...(a.dataset.tariff ? { tariff: a.dataset.tariff as string } : {}) });
    trackYm('cta_click', {
      placement: a.dataset.placement || 'unknown',
      destination: a.dataset.destination || 'unknown',
      ...(a.dataset.tariff ? { tariff: a.dataset.tariff } : {}),
    });
  });
});

/* ---------- FAQ: open tracking + JS-managed close ----------
   A pure-CSS close on <details> is impossible: the UA hides the content
   the moment [open] is removed, so the collapse never animates — and after
   the first cycle Chrome stops animating the open too. So: intercept the
   summary click on an open item, pin the body at 0fr with .is-closing
   (CSS transition runs), remove [open] on transitionend. */
document.querySelectorAll<HTMLDetailsElement>('details.faq').forEach((d) => {
  d.addEventListener('toggle', () => {
    if (d.open) {
      const q = d.querySelector('summary')?.textContent?.trim().slice(0, 80) || 'faq';
      track('faq_open', { question: q });
      trackYm('faq_open', { question: q });
    }
  });
  d.addEventListener('click', (e) => {
    const t = e.target as HTMLElement | null;
    const onSummary = !!t?.closest('summary');
    if (!onSummary || t?.closest('a, button')) return;
    // A click mid-close is swallowed: restarting the transition would snap.
    if (d.classList.contains('is-closing')) {
      e.preventDefault();
      return;
    }
    if (!d.open) return; // opening: native path, CSS animates 0fr -> 1fr
    e.preventDefault();
    d.classList.add('is-closing');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      d.classList.remove('is-closing');
      d.open = false;
    };
    d.querySelector('.faq-body')?.addEventListener('transitionend', finish, { once: true });
    // Fallback: reduced motion zeroes the duration before transitionend
    // can be relied on, and a hidden tab can pause rAF entirely.
    setTimeout(finish, 500);
  });
});

/* ---------- scroll depth ---------- */
const depths = [25, 50, 75, 90];
const fired = new Set<number>();
const onScrollDepth = () => {
  const h = document.documentElement;
  const max = h.scrollHeight - h.clientHeight;
  if (max <= 0) return;
  const pct = (window.scrollY / max) * 100;
  for (const d of depths) {
    if (pct >= d && !fired.has(d)) {
      fired.add(d);
      track('scroll_depth', { depth: `${d}` });
      track(`scroll_${d}`, {});
      trackYm('scroll_depth', { depth: `${d}` });
    }
  }
  // reading progress bar shares the rAF slot
  const bar = document.getElementById('read-progress');
  if (bar && max > 0) bar.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
  // sticky steps progress line
  const steps = document.getElementById('steps-line');
  const stepsSection = document.getElementById('how');
  if (steps && stepsSection) {
    const r = stepsSection.getBoundingClientRect();
    const total = r.height - window.innerHeight * 0.4;
    const done = Math.min(1, Math.max(0, -r.top / (total > 0 ? total : 1)));
    steps.style.setProperty('--p', done.toFixed(4));
  }
};
let depthRaf = 0;
window.addEventListener(
  'scroll',
  () => {
    if (depthRaf) return;
    depthRaf = requestAnimationFrame(() => {
      depthRaf = 0;
      onScrollDepth();
    });
  },
  { passive: true }
);

/* ---------- card spotlight: --mx/--my follow the pointer (rAF-throttled) ---------- */
if (!reduced && window.matchMedia('(pointer: fine)').matches) {
  let spotRaf = 0;
  let px = 0;
  let py = 0;
  let target: Element | null = null;
  document.addEventListener(
    'pointermove',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('.spot') ?? null;
      if (!el) return;
      px = e.clientX;
      py = e.clientY;
      target = el;
      if (!spotRaf) {
        spotRaf = requestAnimationFrame(() => {
          spotRaf = 0;
          const r = target!.getBoundingClientRect();
          const st = (target! as HTMLElement).style;
          st.setProperty('--mx', `${px - r.left}px`);
          st.setProperty('--my', `${py - r.top}px`);
        });
      }
    },
    { passive: true }
  );
}

/* ---------- active nav item ---------- */
{
  const markActiveNav = () => {
    const path = window.location.pathname;
    document
      .querySelectorAll<HTMLAnchorElement>('#site-header nav a, #mobile-menu nav a')
      .forEach((a) => {
        try {
          const url = new URL(a.href);
          // Anchor links such as "/#how" share pathname "/" with the
          // homepage. Comparing pathname alone falsely marks them as the
          // current page on load, so only plain page links can be current.
          if (!url.hash && url.pathname === path) {
            a.setAttribute('aria-current', 'page');
          } else {
            a.removeAttribute('aria-current');
          }
        } catch {
          /* href without a resolvable URL — skip */
        }
      });
  };
  markActiveNav();
}

/* ---------- magnetic primary buttons (fine pointer only) ---------- */
if (!reduced && window.matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll<HTMLElement>('.btn-primary').forEach((btn) => {
    btn.classList.add('btn-magnetic');
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      btn.style.transform = `translate(${(x * 6).toFixed(1)}px, ${(-1 + y * 4).toFixed(1)}px)`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.transform = '';
    });
  });
}

/* ---------- hero location selector (demo, no network probes) ---------- */
{
  const rows = document.querySelectorAll<HTMLButtonElement>('.hero-loc');
  rows.forEach((row) => {
    row.addEventListener('click', () => {
      const loc = row.dataset.loc || '?';
      track('location_select', { loc });
      trackYm('location_select', { loc });
      rows.forEach((r) => {
        const active = r === row;
        r.setAttribute('aria-pressed', String(active));
        const stateEl = r.querySelector<HTMLElement>('.hero-state');
        if (stateEl) {
          stateEl.textContent = active ? 'выбрано' : '';
          stateEl.classList.toggle('text-brand', active);
          stateEl.classList.toggle('text-ink-3', !active);
        }
      });
    });
  });
}

/* ---------- back-to-top + hero window tilt ---------- */
{
  const toTop = document.getElementById('to-top');
  const onScrollTop = () => toTop?.classList.toggle('is-visible', window.scrollY > 700);
  onScrollTop();
  window.addEventListener('scroll', onScrollTop, { passive: true });
  toTop?.addEventListener('click', () =>
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
  );

  const win = document.getElementById('hero-window');
  const hero = document.getElementById('hero');
  if (win && hero && !reduced && window.matchMedia('(pointer: fine)').matches) {
    let tiltRaf = 0;
    hero.addEventListener('pointermove', (e) => {
      if (tiltRaf) return;
      tiltRaf = requestAnimationFrame(() => {
        tiltRaf = 0;
        const r = hero.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        win.style.transform = `perspective(1100px) rotateX(${(-y * 3.2).toFixed(2)}deg) rotateY(${(x * 4.2).toFixed(2)}deg)`;
      });
    });
    hero.addEventListener('pointerleave', () => {
      win.style.transform = '';
    });
  }
}

/* ---------- mobile sticky CTA visibility ---------- */
const mobileCta = document.getElementById('mobile-cta');
const finalCta = document.getElementById('final');
if (mobileCta && 'IntersectionObserver' in window) {
  const hideForFinal = new IntersectionObserver(
    (entries) => {
      const visible = entries[0]?.isIntersecting;
      mobileCta.classList.toggle('is-hidden', !!visible);
    },
    { threshold: 0.15 }
  );
  if (finalCta) hideForFinal.observe(finalCta);
}

/* ---------- cursor-follow ambient glow (desktop, fine pointer only) ---------- */
const glow = document.getElementById('cursor-glow');
if (glow && !reduced && window.matchMedia('(pointer: fine)').matches) {
  let raf = 0;
  let x = -600;
  let y = -600;
  window.addEventListener(
    'pointermove',
    (e) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf) {
        raf = requestAnimationFrame(() => {
          glow.style.opacity = '1';
          glow.style.transform = `translate(${x - 260}px, ${y - 260}px)`;
          raf = 0;
        });
      }
    },
    { passive: true }
  );
}

/* ---------- footer columns: open on desktop, accordeon on mobile ---------- */
{
  const cols = document.querySelectorAll<HTMLDetailsElement>('details.footer-col');
  const mq = window.matchMedia('(min-width: 768px)');
  const syncFooterCols = () => {
    // Two groups stay open on mobile (the most useful ones); on desktop
    // every column renders expanded, like a regular footer grid.
    cols.forEach((d) => {
      d.open = mq.matches || d.dataset.footerDefault === 'open';
    });
  };
  syncFooterCols();
  // Older Safari: matchMedia queries expose addListener instead of the
  // standard addEventListener — guard instead of assuming one API.
  if ('addEventListener' in mq) {
    mq.addEventListener('change', syncFooterCols);
  } else if ('addListener' in mq) {
    (mq as unknown as { addListener: (cb: () => void) => void }).addListener(syncFooterCols);
  }
}

/* ---------- consent + GA4 lazy load (library only after consent) ---------- */
const CONSENT_KEY = 'capybara-consent-v1';
const CONSENT_TTL_MS = 180 * 24 * 60 * 60 * 1000; // an explicit "yes" is remembered for half a year
const CONSENT_SESSION_KEY = 'capybara-consent-session-v1';
const banner = document.getElementById('consent');
let gaConfigured = false;

function loadGtag(id: string) {
  if (document.querySelector('script[data-gtag]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.dataset.gtag = '1';
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  s.onload = () => {
    try {
      // gtag('js', ...) is already sent by the inline snippet in the head.
      const gtag = (window as unknown as { gtag: (...a: unknown[]) => void }).gtag;
      gtag('config', id);
    } catch {
      /* noop */
    }
  };
  document.head.appendChild(s);
}

function configureGA(id: string) {
  if (gaConfigured || !id || id.includes('XXXX')) return;
  gaConfigured = true;
  loadGtag(id);
}

/* ---------- consent + GA4 lazy load (library only after consent) ----------
   Yandex Metrika is NOT here anymore: since 2026-11-07 it loads inline in
   <head> on every page (owner decision — it must fire even on a bounce).
   The consent gate covers GA4 only. */

function applyConsent(value: 'granted' | 'denied') {
  try {
    (window as unknown as { gtag: (...a: unknown[]) => void }).gtag('consent', 'update', {
      analytics_storage: value,
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  } catch {
    /* noop */
  }
  if (value === 'granted') {
    const id =
      document.documentElement.dataset.gaId ||
      (document.getElementById('ga-id')?.textContent?.trim() ?? '');
    if (id) configureGA(id);
  }
}

function readStoredConsent(): 'granted' | 'denied' | null {
  // An explicit "Разрешить" is remembered across visits.
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw === 'granted') return 'granted'; // legacy plain value
    if (raw === 'denied') {
      // A refusal must never silence the visitor for months: drop it and ask
      // again on the next visit.
      localStorage.removeItem(CONSENT_KEY);
    } else if (raw) {
      const parsed = JSON.parse(raw) as { v?: unknown; ts?: unknown };
      if (parsed.v === 'granted' && typeof parsed.ts === 'number') {
        if (Date.now() - parsed.ts < CONSENT_TTL_MS) return 'granted';
        localStorage.removeItem(CONSENT_KEY); // expired — ask again
      } else if (parsed.v === 'denied') {
        localStorage.removeItem(CONSENT_KEY);
      }
    }
  } catch {
    /* noop */
  }
  // "Не сейчас" only lasts for the current visit: the bar comes back on the
  // next one instead of staying hidden for half a year.
  try {
    if (sessionStorage.getItem(CONSENT_SESSION_KEY) === 'denied') return 'denied';
  } catch {
    /* noop */
  }
  return null;
}

function writeStoredConsent(value: 'granted') {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: value, ts: Date.now() }));
  } catch {
    /* noop */
  }
  try {
    sessionStorage.removeItem(CONSENT_SESSION_KEY);
  } catch {
    /* noop */
  }
}

/** "Не сейчас": remembered for this visit only. */
function writeSessionDecline() {
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    /* noop */
  }
  try {
    sessionStorage.setItem(CONSENT_SESSION_KEY, 'denied');
  } catch {
    /* noop */
  }
}

const stored = readStoredConsent();

/**
 * Show or hide the consent bar.
 * The bar is a non-modal region: it never traps focus, so the page stays
 * fully usable while the choice is pending.
 */
function setBannerVisible(visible: boolean) {
  banner?.classList.toggle('hidden', !visible);
  // The mobile sticky CTA and the consent bar would fight for the same
  // bottom strip of the screen, so the sticky bar steps aside while the
  // choice is pending.
  document.documentElement.classList.toggle('has-consent', visible);
  // The footer "Настройки cookie" link only makes sense once a choice has
  // been made — while the banner is up it would be a dead duplicate control.
  document.getElementById('consent-manage')?.classList.toggle('hidden', visible);
}

function declineConsent(event: string) {
  writeSessionDecline();
  applyConsent('denied');
  setBannerVisible(false);
  track(event, {});
}

if (stored === 'granted' || stored === 'denied') {
  setBannerVisible(false);
  applyConsent(stored);
} else {
  setBannerVisible(true);
}

document.getElementById('consent-accept')?.addEventListener('click', () => {
  writeStoredConsent('granted');
  applyConsent('granted');
  setBannerVisible(false);
  track('consent_granted', {});
});
document.getElementById('consent-decline')?.addEventListener('click', () => {
  declineConsent('consent_declined');
});
// Keyboard users must be able to dismiss the banner: Esc = decline.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && banner && !banner.classList.contains('hidden')) {
    declineConsent('consent_escape');
  }
});
// No outside-click dismissal: an accidental tap anywhere recorded a
// "decline" and yanked focus elsewhere. The bar is non-modal, so
// it can simply stay until the visitor picks a button (or Esc).

document.getElementById('consent-manage')?.addEventListener('click', () => {
  try {
    localStorage.removeItem(CONSENT_KEY);
    sessionStorage.removeItem(CONSENT_SESSION_KEY);
  } catch {
    /* noop */
  }
  setBannerVisible(true);
  // Keep the keyboard where the user is: the first control of the bar.
  document.getElementById('consent-accept')?.focus();
});

export {};
