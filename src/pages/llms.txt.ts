import { site, plans, facts, faqs } from '../data/site';
import { guides } from '../data/guides';

/**
 * Machine-readable service summary for AI crawlers (GEO).
 *
 * Built to the llms.txt v2 spec (llmstxt.org): H1 with the site name, a
 * blockquote summary, an optional details block, and then H2 sections that
 * are "file lists" — every item is a markdown hyperlink with an optional
 * note. The links point at the .md version of each page, which the spec
 * recommends for agent-friendly content.
 */
const guideNotes: Record<string, string> = {
  '/tarify/': 'сравнение 30/90/180/360 дней, что входит, возврат',
  '/vless/': 'протокол простыми словами',
  '/chto-takoe-vpn/': 'как работает и что меняется',
  '/bezopasnost-vpn/': 'что VPN защищает, а что нет',
  '/kak-vybrat-lokaciyu/': '38 локаций и что на них влияет',
  '/proverka-skorosti/': 'как мерить скорость честно',
  '/dlya-novichkov/': 'первый раз: от тарифа до соединения',
  '/ne-rabotaet/': '7 шагов, если не подключается',
  '/probny-den/': '10 ГБ трафика на тест, карта не нужна',
  '/oplata/': 'карты, СБП, возврат',
  '/neskolko-ustroystv/': 'слоты и схема с роутером',
  '/telegram-ili-brauzer/': 'два входа в один сервис',
  '/ios/': 'iPhone и iPad',
  '/android/': 'смартфоны и планшеты',
  '/windows/': 'ПК и ноутбуки',
  '/macos/': 'MacBook и iMac',
  '/linux/': 'Ubuntu, Debian и другие',
  '/tv/': 'Smart TV и Android TV',
  '/router/': 'одна настройка для всей сети',
  '/official/': 'факты, тарифы, как отличить от подделок',
  '/belye-spiski/': 'что это, какие сайты доступны, как проверить и почему VPN обходит',
  '/belye-spiski-mts/': 'белые списки у МТС: официальный перечень и обход',
  '/belye-spiski-megafon/': 'белые списки у МегаФона: официальный перечень и обход',
  '/belye-spiski-bilajn/': 'белые списки у Билайна: официальный перечень и обход',
  '/belye-spiski-t2/': 'белые списки у Т2: официальный перечень и обход',
  '/oferta/': 'условия оказания услуг: подписка, платежи, возвраты, реквизиты',
  '/refund/': 'правила возврата средств и как оформить запрос',
  '/privacy/': 'какие данные обрабатывает сайт, Метрика и GA4',
  '/contacts/': 'поддержка в Telegram, оператор сервиса',
  '/vpn-dlya-youtube/': 'как смотреть YouTube плавно',
  '/vpn-dlya-instagram/': 'как вернуть доступ к профилю и Reels',
  '/vpn-dlya-raboty/': 'почта, CRM и видеозвонки: когда VPN нужен на работе',
  '/vpn-dlya-igr/': 'пинг, лаги и игровые серверы',
  '/kak-vybrat-vpn/': '7 критериев выбора и красные флаги',
  '/sravnenie/': 'пять VPN-сервисов по одинаковым критериям: цена, устройства, локации, логи',
  '/fakty/': 'ключевые цифры сервиса в одной таблице с датой обновления страницы',
  '/besplatny-vpn/': 'за что платят бесплатные сервисы и что можно получить бесплатно',
  '/vpn-bez-registracii/': 'аккаунт нужен всегда; карта для первого дня не нужна',
  '/kak-vklyuchit-vpn-na-telefone/': 'iPhone и Android за 5 минут',
  '/vpn-dlya-windows-11/': 'подключение на Windows 11',
  '/happ/': 'как добавить ссылку-подписку Capybara в клиент Happ',
  '/vpn-dlya-telegram/': 'как открыть Telegram через VPN-туннель, начиная с браузера',
  '/capybara-vs-amnezia/': 'Capybara и Amnezia по одинаковым критериям: цена, устройства, бесплатный доступ',
  '/belye-spiski-yota/': 'белые списки у Yota: официальный перечень и обход',
};

const fmtPrice = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

/** Markdown version of a page: /ios/ -> /ios.md, / -> /index.md */
const mdUrl = (path: string) =>
  `${site.siteUrl}${path === '/' ? '/index.md' : `${path.replace(/\/$/, '')}.md`}`;

export async function GET() {
  const url = site.siteUrl;

  const tariffLines = plans.map((p) => {
    const per30 = p.per30Label.replace('≈', 'около ');
    const tail = p.discount > 0 ? `скидка ${p.discount}%, экономия ${fmtPrice(p.savings)}, ${per30}` : per30;
    return `- [${p.days} дней — ${fmtPrice(p.price)}](${mdUrl('/tarify/')}): ${tail}, безлимитный трафик, до 10 устройств (базово 1, слоты докупаются)`;
  });
  const tariffSummary = plans.map((p) => `${p.days} дней — ${fmtPrice(p.price)}`).join(', ');

  const lines = [
    '# Capybara VPN',
    '',
    '> Capybara VPN — VPN-сервис для спокойного и быстрого доступа в интернет. Подключение за пару минут в браузере или через Telegram-бота, без сложных настроек.',
    '',
    `Capybara VPN — VPN-сервис: протокол ${facts.protocol}, ${facts.locations} локаций, ${facts.servers} серверов, каналы до ${facts.speed}. Трафик безлимитный во всех тарифах, ${facts.devicesPerPlan}. Тарифы: ${tariffSummary}. Оплата из России: карты, СБП и другие провайдеры. Пробный период: первый день бесплатно, 10 ГБ трафика, карта не нужна. Управление — браузерная версия или Telegram-бот. Сервис заявляет, что не хранит историю посещений, IP-адреса и DNS-запросы (серверы работают в режиме RAM-only). ${facts.support}. Возврат — по правилам сервиса: до фактического использования услуги; запрос — в поддержку с номером платежа.`,
    '',
    '## Страницы',
    '',
    `- [Главная](${mdUrl('/')}): тарифы, возможности, как это работает, FAQ`,
    ...guides.map(
      (g) => `- [${g.title}](${mdUrl(g.href)})${guideNotes[g.href] ? `: ${guideNotes[g.href]}` : ''}`
    ),
    // Pages outside the guides registry (status + legal) — listed explicitly
    // so agents reading only llms.txt still find them.
    `- [Возврат средств](${mdUrl('/refund/')}): ${guideNotes['/refund/']}`,
    `- [Политика обработки данных](${mdUrl('/privacy/')}): ${guideNotes['/privacy/']}`,
    `- [Условия оказания услуг](${mdUrl('/oferta/')}): ${guideNotes['/oferta/']}`,
    `- [Контакты](${mdUrl('/contacts/')}): ${guideNotes['/contacts/']}`,
    `- [Локации и серверы](${mdUrl('/status/')}): основные точки подключения и протоколы; полный список из 38 локаций открывается в клиенте`,
    '',
    '## Тарифы',
    '',
    ...tariffLines,
    '',
    '## Частые вопросы',
    '',
    ...faqs.map((f) => `- [${f.q}](${mdUrl('/')}): ${f.a}`),
    '',
    '## Служебные файлы',
    '',
    `- [Полный текст сайта](${url}/llms-full.txt): весь сайт одним markdown-файлом`,
    `- [Карта сайта](${url}/sitemap-index.xml): все страницы с датами изменения`,
    `- [Прайс для агентов](${url}/pricing.md): тарифы в machine-readable формате`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
