import { BROWSER_URL } from '../../data/site';

/**
 * Current partner-service host, generated from the same BROWSER_URL as
 * /go/browser/. The Cloudflare Worker tunnel reads this file to learn
 * which host it may reach, so a partner-domain change needs no Worker
 * redeploy. Until this file is pushed, the Worker uses its fallback.
 */
export async function GET() {
  const host = new URL(BROWSER_URL).hostname;
  return new Response(`${host}\n`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
