import { env } from '../config/env.js';
import { DATA_SOURCES, GOOGLE_TRENDS_LABEL } from '../config/constants.js';
import { Category } from '../models/Category.js';
import { GoogleTrendDaily } from '../models/GoogleTrendDaily.js';
import { GoogleTrendInterest } from '../models/GoogleTrendInterest.js';
import { AdapterHealth } from '../models/AdapterHealth.js';
import {
  fetchDailyTrendingSearchesRU,
  fetchInterestOverTimeRU,
} from '../sources/googleTrends/googleTrendsAdapter.js';
import { getOrInitConfig, isCategoryExcluded } from './filterService.js';
import { translateTextCached } from './translationService.js';
import { computeAllTrends, round1 } from './trendCalculator.js';
import { logger } from '../utils/logger.js';

async function recordHealth(status, lastError = '', details = {}) {
  const now = new Date();
  await AdapterHealth.updateOne(
    { adapterKey: DATA_SOURCES.GOOGLE_TRENDS },
    {
      $set: {
        adapterKey: DATA_SOURCES.GOOGLE_TRENDS,
        status,
        lastCheckedAt: now,
        lastError,
        details,
        ...(status === 'live' ? { lastSuccessAt: now } : {}),
      },
    },
    { upsert: true }
  );
}

/**
 * Runs daily Google Trends RU sync:
 * 1. Daily RSS trending searches (cached once per day in GoogleTrendDaily)
 * 2. 7d & 90d interest-over-time for tracked niches + top included categories
 *    (cached per keyword+window+day in GoogleTrendInterest; never refetched same day)
 */
export async function syncGoogleTrendsDaily({
  date = new Date().toISOString().slice(0, 10),
  forceRefresh = false,
  maxCategoryKeywords = 4,
  recompute = true,
} = {}) {
  if (!env.enableGoogleTrends) {
    await recordHealth('disabled', 'ENABLE_GOOGLE_TRENDS=false');
    return {
      ok: false,
      disabled: true,
      dailySaved: 0,
      interestSaved: 0,
      cachedHits: 0,
      errors: ['Google Trends adapter is disabled (ENABLE_GOOGLE_TRENDS=false).'],
    };
  }

  const summary = {
    ok: true,
    date,
    dailySaved: 0,
    dailyCached: false,
    interestSaved: 0,
    cachedHits: 0,
    rateLimited: false,
    errors: [],
  };

  try {
    // 1. Daily RSS trending searches (once per day)
    const existingDailyCount = await GoogleTrendDaily.countDocuments({ date });
    if (existingDailyCount > 0 && !forceRefresh) {
      summary.dailyCached = true;
    } else {
      const rssRes = await fetchDailyTrendingSearchesRU();
      for (const item of rssRes.items || []) {
        const tr = await translateTextCached(item.titleRu);
        await GoogleTrendDaily.updateOne(
          { date, titleRu: item.titleRu },
          {
            $set: {
              ...item,
              date,
              titleEn: tr.translatedText || 'translation unavailable',
              isMock: false,
              source: DATA_SOURCES.GOOGLE_TRENDS,
              label: GOOGLE_TRENDS_LABEL,
            },
          },
          { upsert: true }
        );
        summary.dailySaved += 1;
      }
    }

    // 2. Collect keywords: tracked niches + top included category keywords
    const config = await getOrInitConfig();
    const categories = await Category.find({ isExcluded: false })
      .sort({ priority: 1, level: 1 })
      .lean();
    const topCategories = categories
      .filter((c) => !isCategoryExcluded(c))
      .slice(0, maxCategoryKeywords)
      .map((c) => c.nameRu);

    const targetKeywords = [...new Set([...(config.trackedNiches || []), ...topCategories])].filter(Boolean);

    // 3. Fetch 7d and 90d interest-over-time per keyword (skip if already cached today)
    for (const kw of targetKeywords) {
      for (const windowDays of [7, 90]) {
        const windowKey = windowDays === 90 ? '90d' : '7d';
        const cached = await GoogleTrendInterest.findOne({
          keyword: kw,
          window: windowKey,
          fetchedDate: date,
        }).lean();

        if (cached && !forceRefresh) {
          summary.cachedHits += 1;
          continue;
        }

        try {
          const res = await fetchInterestOverTimeRU(kw, windowDays);
          const pts = res.points || [];
          const firstVal = pts[0]?.value ?? null;
          const latestVal = pts.length > 0 ? pts[pts.length - 1].value : null;
          const delta =
            firstVal !== null && latestVal !== null ? round1(latestVal - firstVal) : null;
          const tr = await translateTextCached(kw);

          await GoogleTrendInterest.updateOne(
            { keyword: kw, window: windowKey, fetchedDate: date },
            {
              $set: {
                keyword: kw,
                keywordEn: tr.translatedText || 'translation unavailable',
                window: windowKey,
                fetchedDate: date,
                geo: 'RU',
                hl: 'ru',
                points: pts,
                latestValue: latestVal,
                delta,
                source: DATA_SOURCES.GOOGLE_TRENDS,
                isMock: false,
                label: GOOGLE_TRENDS_LABEL,
              },
            },
            { upsert: true }
          );
          summary.interestSaved += 1;
        } catch (err) {
          summary.errors.push(err.message);
          if (err?.isRateLimited || err?.status === 429) {
            summary.rateLimited = true;
            summary.ok = false;
            await recordHealth('rate_limited', err.message, { date, keyword: kw });
            logger.warn('Google Trends sync stopped early due to 429 rate limit', { error: err.message });
            if (recompute) await computeAllTrends({ targetDate: date });
            return summary;
          }
        }
      }
    }

    await recordHealth(
      summary.errors.length > 0 ? 'error' : 'live',
      summary.errors[0] || '',
      { date, dailySaved: summary.dailySaved, interestSaved: summary.interestSaved }
    );

    if (recompute) {
      summary.trendSummary = await computeAllTrends({ targetDate: date });
    }
    return summary;
  } catch (err) {
    summary.ok = false;
    summary.errors.push(err.message);
    const status = err?.isRateLimited || err?.status === 429 ? 'rate_limited' : 'error';
    summary.rateLimited = status === 'rate_limited';
    await recordHealth(status, err.message, { date });
    logger.warn('Google Trends sync failed', { status, error: err.message });
    return summary;
  }
}
