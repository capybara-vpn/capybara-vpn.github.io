/**
 * Single source of truth for the whole landing.
 * Change values here once — everything (CTA, pricing, SEO, JSON-LD, OG) updates.
 */

export const TELEGRAM_URL =
  'https://t.me/capybaravpnbot?start=partner_p1_RR66EINZM499Lk-RNN4';

export const BROWSER_URL =
  'https://capybara.direct/partner/p1_RR66EINZM499Lk-RNN4';

// Clean public CTA paths shown in href/status bar. The client script opens
// the partner URL directly on click; these paths are also real static
// redirect pages for no-JS, copied links and middle-click.
// Public, restricted tunnel: the Cloudflare Worker accepts only the
// current BROWSER_URL host, so this link opens just the service site.
export const TUNNEL_SUBSCRIPTION_URL = 'https://tunnel.capybaravpn.xyz/ffd393f46ce7d2a9600dd037e6841dc1';

export const BROWSER_GO_PATH = '/go/browser/';
export const TELEGRAM_GO_PATH = '/go/telegram/';

// Clean public contacts (without partner tracking parameters).
export const SUPPORT_URL = 'https://t.me/capybara_support';
export const SUPPORT_EMAIL = 'info@capybara.press';
export const SUPPORT_PHONE = '+44 7506 030 000';
export const OPERATOR = {
  name: 'MISUTECHLIMITED LTD',
  regNumber: '3231120',
  regDate: '09.02.2023',
  address:
    'SUITE C, LEVEL 7, WORLD TRUST TOWER, 50 STANLEY STREET, CENTRAL, HONG KONG',
} as const;

// Public site origin + base. Production is the custom domain root.
// Change once before deploy.
// Local dev: http://localhost:4321
// Custom domain: https://capybaravpn.xyz (base '/')
// Overridable at build time via SITE_URL env (see .github/workflows/deploy.yml).
// biome-ignore lint: env access is intentional here
const ENV_SITE_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.SITE_URL) ||
  (typeof process !== 'undefined' ? process.env?.SITE_URL : undefined);
export const SITE_URL = (ENV_SITE_URL || 'https://capybaravpn.xyz').replace(
  /\/$/,
  ''
);

// GA4 measurement id. Overridable at build time via the GA_ID repo variable
// (see .github/workflows/deploy.yml) so switching accounts never requires a
// code change. The literal below is the fallback for local builds.
const ENV_GA_ID = typeof process !== 'undefined' ? process.env?.GA_ID : undefined;
export const GA_ID = ENV_GA_ID || 'G-FHS5BR8L5J';

// Yandex Metrika counter id. Overridable at build time via the YM_ID repo
// variable; the literal below is the owner-provided counter (2026-11-07).
// The counter loads inline in <head> on every page — NOT behind the consent
// gate (owner decision: it must fire even on a bounce, see BaseLayout).
const ENV_YM_ID = typeof process !== 'undefined' ? process.env?.YM_ID : undefined;
export const YM_ID = ENV_YM_ID || '114114411';

export const site = {
  brand: 'Capybara VPN',
  lang: 'ru',
  siteUrl: SITE_URL,
  telegramUrl: TELEGRAM_URL,
  browserUrl: BROWSER_URL,
  telegramGo: TELEGRAM_GO_PATH,
  browserGo: BROWSER_GO_PATH,
  gaId: GA_ID,
  ymId: YM_ID,
  themeColor: '#0b0e14',
  logo: {
    src: 'logo-320.png',
    alt: 'Capybara VPN — логотип капибары',
    width: 320,
    height: 320,
  },
  // Clean bot URL without the partner start parameter: sameAs must point at
  // the entity's profiles, not at a tracked deep link.
  telegramProfile: 'https://t.me/capybaravpnbot',
  seo: {
    title: 'Capybara VPN — быстрый VPN от 249 ₽ для всех устройств',
    description:
      'Спокойный VPN по подписке: 38 локаций, безлимитный трафик, протокол VLESS. Первый день — 10 ГБ бесплатно, без карты. Подключение за 5 минут.',
    // meta keywords сознательно не используются: Яндекс и Google их не
    // читают, а одинаковый набор на всех страницах выглядел шаблонно.
  },
} as const;

export interface Plan {
  id: '30d' | '90d' | '180d' | '360d';
  days: 30 | 90 | 180 | 360;
  price: number;
  discount: 0 | 10 | 20 | 30;
  devices: 1;
  traffic: string;
  per30: number;
  per30Label: string;
  savings: number;
  featured?: boolean;
}

/** Entry price used by HowTo estimatedCost across guide pages. */
export const entryPlanPrice = 249;

export const plans: Plan[] = [
  {
    id: '30d',
    days: 30,
    price: 249,
    discount: 0,
    devices: 1,
    traffic: 'Безлим',
    per30: 249,
    per30Label: '249 ₽ / 30 дней',
    savings: 0,
  },
  {
    id: '90d',
    days: 90,
    price: 672,
    discount: 10,
    devices: 1,
    traffic: 'Безлим',
    per30: 224,
    per30Label: '224 ₽ / 30 дней',
    savings: 75,
  },
  {
    id: '180d',
    days: 180,
    price: 1195,
    discount: 20,
    devices: 1,
    traffic: 'Безлим',
    per30: 199,
    per30Label: 'около 199 ₽ / 30 дней',
    savings: 299,
  },
  {
    id: '360d',
    days: 360,
    price: 2092,
    discount: 30,
    devices: 1,
    traffic: 'Безлим',
    per30: 174,
    per30Label: 'около 174 ₽ / 30 дней',
    savings: 896,
    featured: true,
  },
];

/** Extra device slot prices, confirmed by the owner (2026-12-15); 360d added
 * 2026-12-21 by the same formula: slot = 99 * months * (1 - discount),
 * total10 = base + 9 * slot (360d: 99*12*0.7 = 832; 2092 + 9*832 = 9580). */
export const deviceSlotPricing: Record<Plan['id'], { slot: number; total10: number }> = {
  '30d': { slot: 99, total10: 1140 },
  '90d': { slot: 267, total10: 3075 },
  '180d': { slot: 475, total10: 5470 },
  '360d': { slot: 832, total10: 9580 },
};

/** Only numbers that are treated as confirmed product facts. */
export const facts = {
  protocol: 'VLESS',
  locations: 38,
  locationsLabel: '38 локаций',
  servers: '100+',
  serversLabel: '100+ серверов',
  speed: '10 Гбит/с',
  speedNote: 'каналы до 10 Гбит/с',
  traffic: 'Безлим',
  devicesPerPlan: 'до 10 устройств на тариф (базово 1, слоты докупаются)',
  platforms: ['iOS', 'Android', 'Windows', 'macOS', 'Linux', 'TV', 'Роутер'] as const,
  support: 'Поддержка в Telegram',
} as const;

/** Single source of truth for the visible homepage FAQ *and* the FAQPage JSON-LD.
 * Edit answers here once — Faq.astro and BaseLayout stay in sync by construction. */
export const faqs = [
  {
    q: 'Что такое Capybara VPN?',
    a: 'Capybara VPN — сервис для спокойного и быстрого доступа в интернет. Вы выбираете тариф, открываете Capybara VPN в браузере или Telegram и подключаетесь по короткой инструкции — без сложных настроек.',
  },
  {
    q: 'Это вообще законно?',
    a: 'Да. VPN легален: это технология шифрования трафика, которую используют банки, корпорации и обычные пользователи для защиты данных.',
  },
  {
    q: 'Сколько стоит подписка?',
    a: '30 дней — 249 ₽, 90 дней — 672 ₽ со скидкой 10% (экономия 75 ₽), 180 дней — 1 195 ₽ со скидкой 20% (экономия 299 ₽), 360 дней — 2 092 ₽ со скидкой 30% (экономия 896 ₽). В пересчёте: 249 ₽, 224 ₽, около 199 ₽ и около 174 ₽ за 30 дней соответственно.',
  },
  {
    q: 'Есть ли пробный период?',
    a: 'Да. Первый день бесплатно, без привязки карты: вы получаете 10 ГБ трафика на тест. Выбираете устройство, подключаетесь за пару минут и проверяете скорость и стабильность на своём интернете. Понравилось — выбираете тариф.',
  },
  {
    q: 'Сколько устройств можно подключить?',
    a: 'Цена тарифа по умолчанию — за 1 устройство одновременно. Нужно больше — докупите дополнительные слоты прямо в сервисе (точная цена видна перед оплатой): всего до 10 устройств на тариф. Сервис работает на iOS, Android, Windows, macOS, Linux, TV и роутерах.',
  },
  {
    q: 'Точно ли не сохраняются логи?',
    a: 'Capybara VPN не хранит историю посещений, IP-адреса и DNS-запросы. Серверы работают в режиме RAM-only без долговременных логов.',
  },
  {
    q: 'Какие платформы поддерживаются?',
    a: 'iOS, Android, Windows, macOS, Linux, TV и роутеры. Интерфейс управления — браузерная версия или Telegram-бот, а подключение настраивается на вашем устройстве.',
  },
  {
    q: 'Что такое VLESS?',
    a: 'Современный протокол подключения, который использует Capybara VPN. На практике для вас это значит: быстрое соединение без ручной настройки конфигов — всё уже подготовлено в сервисе.',
  },
  {
    q: 'Работает ли при белых списках?',
    a: 'Да. Трафик Capybara VPN выглядит как обычный и проходит там, где действуют белые списки и ограничения. Если какая-то локация недоступна — напишите в поддержку, подскажут рабочую.',
  },
  {
    q: 'Есть ли ограничения по трафику?',
    a: 'Нет. Во всех тарифах (30, 90, 180 и 360 дней) трафик безлимитный.',
  },
  {
    q: 'Как подключиться?',
    a: 'Три шага: выберите тариф, откройте Capybara VPN в браузере или в Telegram и следуйте короткой инструкции — выберите локацию и включите соединение. Обычно это занимает несколько минут.',
  },
  {
    q: 'Как оплатить из России?',
    a: 'Доступны популярные способы оплаты: карты, СБП и другие провайдеры, подключённые к сервису.',
  },
  {
    q: 'Что если не работает на каком-то сайте?',
    a: 'Напишите в поддержку — подскажем рабочую локацию или протокол. Обычно помогает смена сервера или обновление подписки.',
  },
  {
    q: 'Можно ли вернуть деньги?',
    a: 'Возврат — только до фактического использования услуги: если через сервис прошёл трафик от 1 МБ и больше, услуга считается оказанной, возврат невозможен; комиссии платёжных систем не возвращаются. Запрос — в поддержку с номером платежа, подробные правила — на странице «Возврат средств».',
  },
  {
    q: 'Где доступна поддержка?',
    a: 'Поддержка Capybara VPN работает через Telegram. Если что-то не подключается или есть вопрос по тарифу — напишите, помогут.',
  },
] as const;

export const nav = [
  { href: '/tarify/', label: 'Тарифы' },
  { href: '/#how', label: 'Как работает' },
  { href: '/sravnenie/', label: 'Сравнение' },
  { href: '/belye-spiski/', label: 'Белые списки' },
  { href: '/status/', label: 'Локации' },
] as const;
