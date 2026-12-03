import googleTrends from 'google-trends-api';
import { env } from '../../config/env.js';
import { DATA_SOURCES, GOOGLE_TRENDS_LABEL } from '../../config/constants.js';
import {
  PoliteTaskQueue,
  pickRandomUserAgent,
  randomDelayMs,
  sleep,
  withBackoff,
} from '../../utils/rateLimiter.js';

const RSS_URL = 'https://trends.google.com/trending/rss?geo=RU';

// Strictly serialize Google Trends calls with polite spacing to avoid 429s
const gtQueue = new PoliteTaskQueue({ concurrency: 1, minIntervalMs: 2000 });

export class GoogleTrendsError extends Error {
  constructor(message, { status = 500, isRateLimited = false } = {}) {
    super(message);
    this.name = 'GoogleTrendsError';
    this.status = status;
    this.isRateLimited = isRateLimited;
  }
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

/**
 * Parses Google Trends Daily RSS XML (geo=RU).
 */
export function parseTrendingRssXml(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const titleRu = extractTag(block, 'title');
    if (!titleRu) continue;

    const approxTraffic = extractTag(block, 'ht:approx_traffic');
    const pubDate = extractTag(block, 'pubDate');
    const pictureUrl = extractTag(block, 'ht:picture');

    const relatedNewsLinks = [];
    const newsRegex = /<ht:news_item>([\s\S]*?)<\/ht:news_item>/gi;
    let newsMatch;
    while ((newsMatch = newsRegex.exec(block)) !== null) {
      const nb = newsMatch[1];
      const newsTitle = extractTag(nb, 'ht:news_item_title');
      const newsUrl = extractTag(nb, 'ht:news_item_url');
      const newsSource = extractTag(nb, 'ht:news_item_source');
      if (newsUrl || newsTitle) {
        relatedNewsLinks.push({
          title: newsTitle,
          url: newsUrl,
          source: newsSource,
        });
      }
    }

    items.push({
      titleRu,
      approxTraffic,
      pubDate,
      pictureUrl,
      relatedNewsLinks,
      geo: 'RU',
      source: DATA_SOURCES.GOOGLE_TRENDS,
      isMock: false,
      label: GOOGLE_TRENDS_LABEL,
    });
  }

  return items;
}

/**
 * Fetches daily trending searches from Google Trends RU RSS.
 */
export async function fetchDailyTrendingSearchesRU() {
  if (!env.enableGoogleTrends) {
    return { disabled: true, items: [] };
  }

  return gtQueue.enqueue(() =>
    withBackoff(async () => {
      await sleep(randomDelayMs(800, 1800));
      const res = await fetch(RSS_URL, {
        headers: {
          'User-Agent': pickRandomUserAgent(),
          'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
        },
      });

      if (res.status === 429) {
        throw new GoogleTrendsError('Google Trends RSS returned HTTP 429 (rate limited).', {
          status: 429,
          isRateLimited: true,
        });
      }
      if (!res.ok) {
        throw new GoogleTrendsError(`Google Trends RSS HTTP ${res.status}`, { status: res.status });
      }

      const xml = await res.text();
      if (!xml.includes('<rss') && !xml.includes('<item>')) {
        throw new GoogleTrendsError('Google Trends RSS returned unexpected non-XML payload.', {
          status: 502,
        });
      }

      return {
        disabled: false,
        items: parseTrendingRssXml(xml),
        label: GOOGLE_TRENDS_LABEL,
        source: DATA_SOURCES.GOOGLE_TRENDS,
        isMock: false,
      };
    })
  );
}

/**
 * Fetches 7-day or 90-day relative (0-100) interest-over-time for a keyword in Russia (geo=RU, hl=ru).
 * Handles 429 / HTML block pages gracefully without crashing.
 */
export async function fetchInterestOverTimeRU(keyword, windowDays = 7) {
  if (!env.enableGoogleTrends) {
    return { disabled: true, points: [] };
  }

  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - windowDays * 24 * 60 * 60 * 1000);

  return gtQueue.enqueue(() =>
    withBackoff(
      async () => {
        await sleep(randomDelayMs(1200, 2600));
        let raw;
        try {
          raw = await googleTrends.interestOverTime({
            keyword,
            startTime,
            endTime,
            geo: 'RU',
            hl: 'ru',
          });
        } catch (err) {
          const msg = err?.message || String(err);
          const is429 = /429|Too Many Requests|quota/i.test(msg);
          throw new GoogleTrendsError(
            is429
              ? `Google Trends rate-limited (429) for "${keyword}".`
              : `Google Trends error for "${keyword}": ${msg}`,
            { status: is429 ? 429 : 502, isRateLimited: is429 }
          );
        }

        if (typeof raw === 'string' && raw.trim().startsWith('<')) {
          const is429 = /429|unusual traffic|sorry/i.test(raw);
          throw new GoogleTrendsError(
            is429
              ? `Google Trends returned HTTP 429 / traffic-check HTML for "${keyword}".`
              : `Google Trends returned HTML instead of JSON for "${keyword}".`,
            { status: is429 ? 429 : 502, isRateLimited: is429 }
          );
        }

        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const timeline = parsed?.default?.timelineData || [];
        const points = timeline.map((pt) => {
          const tsMs = Number(pt.time) * 1000;
          const dateStr = Number.isFinite(tsMs)
            ? new Date(tsMs).toISOString().slice(0, 10)
            : '';
          const value = Array.isArray(pt.value) ? Number(pt.value[0] ?? 0) : 0;
          return {
            date: dateStr,
            value: Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0)),
            isPartial: Boolean(pt.isPartial),
          };
        }).filter((p) => p.date);

        return {
          disabled: false,
          keyword,
          window: windowDays === 90 ? '90d' : '7d',
          geo: 'RU',
          hl: 'ru',
          points,
          source: DATA_SOURCES.GOOGLE_TRENDS,
          isMock: false,
          label: GOOGLE_TRENDS_LABEL,
        };
      },
      { maxRetries: 2, baseDelayMs: 2500 }
    )
  );
}
