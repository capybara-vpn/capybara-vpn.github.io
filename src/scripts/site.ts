/**
 * Lightweight client behaviour: theme, header, mobile menu, site search,
 * card spotlights, reveals, reading progress, analytics (consent-aware),
 * mobile CTA visibility, FAQ tracking, rail pause control.
 * No framework, no animation libraries: entrance motion is CSS + IntersectionObserver.
 */
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let analyticsAllowed = false;

function setMobileMenuOpen(v: boolean, returnFocus = false) {
  const menu = document.getElementById('mobile-menu');
  const btn = document.getElementById('menu-btn');
  const inertIds = [
    'header-logo',
    'header-cta',
    'header-search',
    'header-nav',
    'header-trial',
    'search-open',
    'theme-toggle',
    'main',
    'mobile-cta',
    'consent',
  ];
  const inertTargets = [
    ...inertIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el),
    ...document.querySelectorAll<HTMLElement>('footer'),
  ];

  menu?.classList.toggle('open', v);
  document.documentElement.classList.toggle('menu-open', v);
  inertTargets.forEach((el) => {
    el.inert = v;
  });
  btn?.setAttribute('aria-expanded', String(v));
  btn?.setAttribute('aria-label', v ? 'Закрыть меню' : 'Открыть меню');
  if (v) {
    menu?.querySelector<HTMLElement>('a[href], button')?.focus();
  } else if (returnFocus) {
    btn?.focus();
  }
}

/* ---------- theme (light / dark) ----------
   The boot script in <head> has already set html[data-theme] before first
   paint (dark by default, light only when stored). This reacts to the toggle. */
{
  const root = document.documentElement;
  const meta = document.getElementById('meta-theme-color');
  const CHROME: Record<'light' | 'dark', string> = { light: '#f7f5f1', dark: '#151b20' };
  const set = (t: 'light' | 'dark') => {
    root.dataset.theme = t;
    if (meta) meta.setAttribute('content', CHROME[t]);
    try {
      localStorage.setItem('capybara-theme', t);
    } catch {
      /* noop */
    }
  };
  // Two toggle buttons exist: one in the header (lg+) and one in the mobile menu.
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
  btn?.addEventListener('click', () => setMobileMenuOpen(!menu?.classList.contains('open')));
  menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMobileMenuOpen(false)));
  menu?.querySelector('.menu-veil')?.addEventListener('click', () => setMobileMenuOpen(false, true));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu?.classList.contains('open')) {
      e.preventDefault();
      setMobileMenuOpen(false, true);
      return;
    }
    // Focus trap while the sheet is open: Tab cycles inside the menu.
    if (e.key === 'Tab' && menu?.classList.contains('open')) {
      const items = [...menu.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const focusOutsideMenu = !menu.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || focusOutsideMenu)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || focusOutsideMenu)) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

function track(name: string, params: Record<string, string> = {}) {
  if (!analyticsAllowed) return;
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
  const statusEl = document.getElementById('search-status');
  const openBtn = document.getElementById('search-open');
  const basePath = (import.meta.env.BASE_URL ?? '/').replace(/\/$/, '');
  let entries: SearchEntry[] | null = null;
  let entriesPromise: Promise<SearchEntry[]> | null = null;
  let trackedOpen = false;
  let activeIndex = -1;
  let searchTimer = 0;

  async function loadIndex(): Promise<SearchEntry[]> {
    if (entries) return entries;
    if (!entriesPromise) {
      entriesPromise = fetch(`${basePath}/search-index.json`)
        .then((res) => {
          if (!res.ok) throw new Error(`search index: ${res.status}`);
          return res.json() as Promise<SearchEntry[]>;
        })
        .then((data) => {
          entries = data;
          return data;
        })
        .catch((err) => {
          entriesPromise = null;
          throw err;
        });
    }
    return entriesPromise;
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

  function resultLinks(): HTMLAnchorElement[] {
    if (!results) return [];
    return [...results.querySelectorAll<HTMLAnchorElement>('a.search-result')];
  }

  function setStatus(text: string) {
    if (statusEl) statusEl.textContent = text;
  }

  function setActive(next: number) {
    const links = resultLinks();
    if (!links.length) {
      activeIndex = -1;
      input?.removeAttribute('aria-activedescendant');
      return;
    }
    activeIndex = (next + links.length) % links.length;
    links.forEach((a, i) => {
      const active = i === activeIndex;
      a.setAttribute('aria-selected', String(active));
      a.classList.toggle('bg-surface-2', active);
      if (active) {
        input?.setAttribute('aria-activedescendant', a.id);
        a.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function clearResults() {
    if (results) results.innerHTML = '';
    resultsWrap?.classList.add('hidden');
    input?.setAttribute('aria-expanded', 'false');
    input?.removeAttribute('aria-activedescendant');
    activeIndex = -1;
    setStatus('');
  }

  async function render(query: string) {
    if (!results || !input) return;
    const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
    results.innerHTML = '';
    if (!tokens.length) {
      clearResults();
      return;
    }
    let data: SearchEntry[];
    setStatus('Загрузка поиска…');
    if (!entries) {
      resultsWrap?.classList.remove('hidden');
      input.setAttribute('aria-expanded', 'true');
      const li = document.createElement('li');
      li.className = 'px-3 py-2 text-[13.5px] text-ink-3';
      li.setAttribute('role', 'presentation');
      li.setAttribute('aria-live', 'polite');
      li.textContent = 'Загрузка поиска…';
      results.appendChild(li);
    }
    try {
      data = await loadIndex();
    } catch {
      resultsWrap?.classList.remove('hidden');
      input.setAttribute('aria-expanded', 'true');
      const li = document.createElement('li');
      li.className = 'px-3 py-2 text-[13.5px] text-ink-3';
      li.setAttribute('role', 'presentation');
      li.setAttribute('aria-live', 'polite');
      li.textContent = 'Не удалось загрузить поиск. Попробуйте обновить страницу.';
      results.appendChild(li);
      setStatus('Ошибка загрузки поиска');
      return;
    }
    // Ignore a stale response if the user kept typing.
    if (query !== input.value) return;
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
    input.setAttribute('aria-expanded', 'true');
    activeIndex = -1;
    if (!scored.length) {
      const li = document.createElement('li');
      li.className = 'px-3 py-2 text-[13.5px] text-ink-3';
      li.setAttribute('role', 'presentation');
      li.textContent = 'Ничего не нашлось. Попробуйте другие слова — например, название устройства или «белые списки».';
      li.setAttribute('aria-live', 'polite');
      results.appendChild(li);
      setStatus('Ничего не найдено');
      return;
    }
    setStatus(`Найдено страниц: ${scored.length}`);
    scored.forEach(({ e }, index) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'presentation');
      const a = document.createElement('a');
      a.id = `search-option-${index}`;
      a.setAttribute('role', 'option');
      a.setAttribute('aria-selected', 'false');
      a.href = `${basePath}${e.url}`;
      a.className = 'search-result block rounded-xl px-3 py-2.5 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2';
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
    });
  }

  function setOpen(v: boolean) {
    if (!searchWrap || !input) return;
    searchWrap.classList.toggle('hidden', !v);
    searchWrap.classList.toggle('flex', v);
    document.documentElement.classList.toggle('search-open', v);
    openBtn?.setAttribute('aria-expanded', String(v));
    if (v) {
      void loadIndex().catch(() => {});
      if (!trackedOpen) {
        trackedOpen = true;
        track('search_open', {});
        trackYm('search_open', {});
      }
      input.value = '';
      clearResults();
      input.focus();
    } else {
      clearResults();
      const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
      const target = isDesktop ? openBtn : document.getElementById('menu-btn');
      target?.focus();
    }
  }

  openBtn?.addEventListener('click', () => setOpen(true));
  // Mobile-menu entry point (header search button is hidden below lg):
  // close the sheet first, then expand the search in the pill.
  document.getElementById('search-open-mobile')?.addEventListener('click', () => {
    setMobileMenuOpen(false);
    setOpen(true);
  });
  document.getElementById('search-close')?.addEventListener('click', () => setOpen(false));
  input?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    const value = input.value;
    searchTimer = window.setTimeout(() => void render(value), 120);
  });
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(activeIndex + 1);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(activeIndex - 1);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      track('search_used', { query: input.value.trim().slice(0, 40) });
      trackYm('search_used', { query: input.value.trim().slice(0, 40) });
      const links = resultLinks();
      const chosen = activeIndex >= 0 ? links[activeIndex] : links[0];
      if (chosen) window.location.href = chosen.href;
    }
  });
  results?.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    let path = a.getAttribute('href') || '';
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
    const typing =
      !!t &&
      (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    const isOpen = !!searchWrap && !searchWrap.classList.contains('hidden');
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
      e.preventDefault();
      setOpen(true);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    const isOpen = !!searchWrap && !searchWrap.classList.contains('hidden');
    if (!isOpen) return;
    const target = e.target as Node | null;
    if (target && searchWrap && !searchWrap.contains(target) && !openBtn?.contains(target)) {
      setOpen(false);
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
   The observer itself is set up by the inline script in BaseLayout's head. */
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
          const current = Number((el.textContent || '').replace(/\D/g, '')) || 0;
          if (current === target) return;
          const t0 = performance.now();
          const dur = 900;
          const step = (t: number) => {
            // DeviceSelector may have retargeted the price mid-count-up:
            // never overwrite a newer value with this stale tween.
            if (Number(el.dataset.count || '0') !== target) return;
            const k = Math.min(1, (t - t0) / dur);
            const eased = 1 - Math.pow(1 - k, 3);
            el.textContent = `${Math.round(current + (target - current) * eased).toLocaleString('ru-RU')}`;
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

/* ---------- CTA click tracking (never blocks navigation) ----------
   CTA hrefs are clean internal /go/browser/ and /go/telegram/ paths; the
   static /go/ pages redirect to the partner URL. Tracking must not call
   window.open(): pop-up blockers turn that into a blocked-popup warning. */
document.querySelectorAll<HTMLAnchorElement>('a[data-cta]').forEach((a) => {
  a.addEventListener('click', () => {
    track('cta_click', {
      placement: a.dataset.placement || 'unknown',
      destination: a.dataset.destination || 'unknown',
      ...(a.dataset.tariff ? { tariff: a.dataset.tariff } : {}),
    });
    const alias = `${a.dataset.placement || 'x'}_${a.dataset.destination || 'y'}_click`;
    track(alias, { ...(a.dataset.tariff ? { tariff: a.dataset.tariff as string } : {}) });
    trackYm('cta_click', {
      placement: a.dataset.placement || 'unknown',
      destination: a.dataset.destination || 'unknown',
      ...(a.dataset.tariff ? { tariff: a.dataset.tariff } : {}),
    });
  });
});

document.getElementById('share-btn')?.addEventListener('click', () => {
  track('share_click', {});
  trackYm('share_click', {});
});

/* ---------- FAQ: open tracking + JS-managed close ---------- */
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
    if (d.classList.contains('is-closing')) {
      e.preventDefault();
      return;
    }
    if (!d.open) return;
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
    setTimeout(finish, 500);
  });
});

/* ---------- scroll depth + reading progress + steps line ---------- */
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
  const bar = document.getElementById('read-progress');
  if (bar && max > 0) bar.style.transform = `scaleX(${Math.min(1, window.scrollY / max)})`;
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
  const rows = [...document.querySelectorAll<HTMLButtonElement>('.hero-loc')];
  rows.forEach((row) => {
    row.setAttribute('role', 'radio');
    row.setAttribute('aria-checked', String(row.getAttribute('aria-pressed') === 'true'));
    row.removeAttribute('aria-pressed');
    row.tabIndex = row.getAttribute('aria-checked') === 'true' ? 0 : -1;
    row.addEventListener('keydown', (e) => {
      const idx = rows.indexOf(row);
      let nextIdx: number | null = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nextIdx = (idx + 1) % rows.length;
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nextIdx = (idx - 1 + rows.length) % rows.length;
      if (nextIdx !== null) {
        e.preventDefault();
        rows[nextIdx].focus();
        rows[nextIdx].click();
      }
    });
    row.addEventListener('click', () => {
      const loc = row.dataset.loc || '?';
      track('location_select', { loc });
      trackYm('location_select', { loc });
      rows.forEach((r) => {
        const active = r === row;
        r.setAttribute('aria-checked', String(active));
        r.tabIndex = active ? 0 : -1;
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

/* ---------- back-to-top + hero window tilt + mobile sticky CTA ---------- */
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
          raf = 0;
          glow.style.opacity = '1';
          glow.style.transform = `translate(${x - 260}px, ${y - 260}px)`;
        });
      }
    },
    { passive: true }
  );
}

/* ---------- footer columns: open on desktop, accordion on mobile ---------- */
{
  const cols = document.querySelectorAll<HTMLDetailsElement>('details.footer-col');
  const mq = window.matchMedia('(min-width: 768px)');
  const syncFooterCols = () => {
    cols.forEach((d) => {
      d.open = mq.matches || d.dataset.footerDefault === 'open';
      const summary = d.querySelector('summary');
      if (summary) {
        // On desktop the summaries are inert (clicks cancelled, columns
        // forced open), so they must not stay keyboard-focusable.
        if (mq.matches) summary.setAttribute('tabindex', '-1');
        else summary.removeAttribute('tabindex');
      }
    });
  };
  cols.forEach((d) => {
    d.querySelector('summary')?.addEventListener('click', (e) => {
      if (mq.matches) e.preventDefault();
    });
  });
  syncFooterCols();
  if ('addEventListener' in mq) {
    mq.addEventListener('change', syncFooterCols);
  } else if ('addListener' in mq) {
    (mq as unknown as { addListener: (cb: () => void) => void }).addListener(syncFooterCols);
  }
}

/* ---------- consent + GA4 lazy load (library only after consent) ----------
   Yandex Metrika loads inline in <head> on every page (owner decision —
   2026-11-07). The consent gate covers GA4 only. */
const CONSENT_KEY = 'capybara-consent-v1';
const CONSENT_TTL_MS = 180 * 24 * 60 * 60 * 1000;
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

function applyConsent(value: 'granted' | 'denied') {
  analyticsAllowed = value === 'granted';
  const id =
    document.documentElement.dataset.gaId ||
    (document.getElementById('ga-id')?.textContent?.trim() ?? '');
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
  try {
    if (id) {
      (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = value !== 'granted';
    }
  } catch {
    /* noop */
  }
  if (value === 'granted' && id) configureGA(id);
}

function readStoredConsent(): 'granted' | 'denied' | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (raw === 'granted') return 'granted';
    if (raw === 'denied') {
      localStorage.removeItem(CONSENT_KEY);
    } else if (raw) {
      const parsed = JSON.parse(raw) as { v?: unknown; ts?: unknown };
      if (parsed.v === 'granted' && typeof parsed.ts === 'number') {
        if (Date.now() - parsed.ts < CONSENT_TTL_MS) return 'granted';
        localStorage.removeItem(CONSENT_KEY);
      } else if (parsed.v === 'denied') {
        localStorage.removeItem(CONSENT_KEY);
      }
    }
  } catch {
    /* noop */
  }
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

function setBannerVisible(visible: boolean) {
  banner?.classList.toggle('hidden', !visible);
  document.documentElement.classList.toggle('has-consent', visible);
  document.getElementById('consent-manage')?.classList.toggle('hidden', visible);
}

function declineConsent(event: string) {
  writeSessionDecline();
  applyConsent('denied');
  setBannerVisible(false);
  track(event, {});
}

if (stored === 'granted') {
  setBannerVisible(false);
  applyConsent('granted');
} else if (stored === 'denied') {
  setBannerVisible(false);
  applyConsent('denied');
} else {
  analyticsAllowed = false;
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

// Esc dismisses the consent bar only when no other overlay handled the key.
// Menu and search handlers call preventDefault() first, so one Esc never
// silently declines analytics while closing a sheet.
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented) return;
  if (
    document.documentElement.classList.contains('menu-open') ||
    document.documentElement.classList.contains('search-open')
  ) {
    return;
  }
  if (e.key === 'Escape' && banner && !banner.classList.contains('hidden')) {
    declineConsent('consent_escape');
  }
});

document.getElementById('consent-manage')?.addEventListener('click', () => {
  try {
    localStorage.removeItem(CONSENT_KEY);
    sessionStorage.removeItem(CONSENT_SESSION_KEY);
  } catch {
    /* noop */
  }
  applyConsent('denied');
  setBannerVisible(true);
  document.getElementById('consent-accept')?.focus();
});

export {};
