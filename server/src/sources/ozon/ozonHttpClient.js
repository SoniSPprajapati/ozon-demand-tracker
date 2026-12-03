import { env } from '../../config/env.js';
import {
  PoliteTaskQueue,
  pickRandomUserAgent,
  randomDelayMs,
  sleep,
  withBackoff,
} from '../../utils/rateLimiter.js';
import { getNextProxyDispatcher } from '../../utils/proxy.js';
import { logger } from '../../utils/logger.js';

const sharedQueue = new PoliteTaskQueue({
  concurrency: env.scraperConcurrency,
  minIntervalMs: 800,
});

export class OzonBlockedError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'OzonBlockedError';
    this.isBlocked = true;
    this.status = details.status || 403;
    this.details = details;
  }
}

export class OzonDisabledError extends Error {
  constructor() {
    super('Live Ozon adapter is disabled (ENABLE_OZON_LIVE=false).');
    this.name = 'OzonDisabledError';
    this.isDisabled = true;
  }
}

function detectAntibotGate(status, html) {
  const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/is);
  const title = titleMatch ? titleMatch[1].trim() : '';
  const challengeIdMatch = html.match(/fab_chlg_[A-Za-z0-9_]+/);
  const blocked =
    status === 403 ||
    status === 429 ||
    /Antibot Challenge Page/i.test(title) ||
    /abt-challenge|не робот|not a robot|Доступ ограничен/i.test(html);

  return {
    blocked,
    status,
    title,
    challengeId: challengeIdMatch ? challengeIdMatch[0] : null,
  };
}

/**
 * Polite HTTP fetcher for live Ozon adapter.
 * - Never runs when ENABLE_OZON_LIVE=false.
 * - Never attempts to solve/bypass CAPTCHA or anti-bot gates.
 */
export async function politeOzonGet(targetUrl) {
  if (!env.enableOzonLive) {
    throw new OzonDisabledError();
  }

  return sharedQueue.enqueue(() =>
    withBackoff(async () => {
      await sleep(randomDelayMs());

      const { dispatcher, proxyUrl } = getNextProxyDispatcher();
      const ua = pickRandomUserAgent();
      const cookies = new Map();
      let currentUrl = targetUrl;

      for (let hop = 0; hop < 5; hop++) {
        const cookieHeader = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
        const res = await fetch(currentUrl, {
          redirect: 'manual',
          dispatcher,
          headers: {
            'User-Agent': ua,
            Accept: 'text/html,application/json;q=0.9,*/*;q=0.8',
            'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
          },
        });

        const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
        for (const raw of setCookies) {
          const [kv] = raw.split(';');
          const eqIdx = kv.indexOf('=');
          if (eqIdx > 0) {
            cookies.set(kv.slice(0, eqIdx).trim(), kv.slice(eqIdx + 1).trim());
          }
        }

        const location = res.headers.get('location');
        if (res.status >= 300 && res.status < 400 && location) {
          currentUrl = new URL(location, currentUrl).toString();
          continue;
        }

        const body = await res.text();
        const blockCheck = detectAntibotGate(res.status, body);
        if (blockCheck.blocked) {
          logger.warn('Live Ozon request blocked by anti-bot/rate-limit gate', {
            url: targetUrl,
            proxy: proxyUrl || 'direct',
            ...blockCheck,
          });
          throw new OzonBlockedError(
            `Ozon blocked request (${blockCheck.status}) — stopping without bypassing anti-bot.`,
            blockCheck
          );
        }

        if (!res.ok) {
          const err = new Error(`Ozon HTTP ${res.status} for ${targetUrl}`);
          err.status = res.status;
          throw err;
        }

        return { status: res.status, finalUrl: currentUrl, body };
      }

      throw new Error(`Exceeded redirect limit for ${targetUrl}`);
    })
  );
}
