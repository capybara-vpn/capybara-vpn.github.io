import { site, plans, facts } from '../data/site';
import { lastModifiedDate } from '../lib/dates';

/**
 * /pricing.md — the same tariffs in a form an agent can parse without
 * rendering the page. AI assistants and buying agents skip a site whose
 * prices they cannot read, and they can read this.
 *
 * Format follows the convention for machine-readable pricing files: a
 * heading per tier, then explicit price, limits and features.
 */
const url = site.siteUrl;
const updated = lastModifiedDate('/tarify/');

const fmt = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

export async function GET() {
  const tiers = plans.map((p) => {
    const per30 = p.per30Label.replace('≈', 'около ');
    const discount = p.discount > 0 ? ` (скидка ${p.discount}%, экономия ${fmt(p.savings)})` : '';
    return [
      `### ${p.days} дней — ${fmt(p.price)}`,
      '',
      `- Price: ${fmt(p.price)} за ${p.days} дней${discount}`,
      `- Equivalent per 30 days: ${per30}`,
      '- Limits: 1 device by default; up to 10 devices at a time via extra device slots (sold separately, price shown before payment)',
      '- Traffic: unlimited',
      `- Locations: ${facts.locations}, servers: ${facts.servers}, channel speed: up to ${facts.speed}`,
      '- Protocol: VLESS (pre-configured, no manual setup)',
      `- Platforms: ${[...facts.platforms].join(', ')}`,
      '',
    ];
  });

  const lines = [
    '# Pricing — Capybara VPN',
    '',
    'VPN-сервис с подпиской. Подключение в браузере или через Telegram-бот,',
    'настройка полностью автоматическая: вы получаете готовую ссылку-подписку',
    '(одна для всех устройств), добавляете её в VPN-клиент, выбираете локацию и',
    'включаете соединение.',
    '',
    '## Free',
    '- Price: 0 ₽ (первый день)',
    '- Limits: 10 ГБ трафика на тест, 1 устройство одновременно (те же правила по устройствам, что и в платных тарифах)',
    '- Features: те же локации, серверы и протокол, что и в платных тарифах',
    '- Card required: no',
    '',
    '## Paid',
    '',
    ...tiers.flat(),
    '## Payment',
    '- Methods: банковские карты, СБП и другие подключённые провайдеры',
    '- Currency: RUB',
    '- Recurring: нет — подписка оплачивается на выбранный срок и продлевается вручную',
    '- Refunds: по правилам сервиса — до фактического использования услуги; если через сервис прошёл трафик менее 1 МБ, запрос рассматривается индивидуально и оформляется в поддержке с номером платежа',
    '',
    '## Support',
    '- Channel: Telegram, живые люди, отвечают по конкретной ситуации',
    '- Hours: ежедневно',
    '',
    '## Links',
    `- Официальный сайт: ${url}/`,
    `- Тарифы подробно: ${url}/tarify/`,
    `- Как оплатить: ${url}/oplata/`,
    `- Бесплатный день: ${url}/probny-den/`,
    `- Официальная страница сервиса: ${url}/official/`,
    `- Подключение в браузере: ${site.browserUrl}`,
    `- Подключение в Telegram: ${site.telegramUrl}`,
    '',
    `Last updated: ${updated}`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
