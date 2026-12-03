import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { RunLog } from '../models/RunLog.js';
import { getActiveCollectionAdapters } from '../sources/ozon/adapterRegistry.js';
import { translateTextCached } from './translationService.js';
import { findMatchedExcludeKeyword, getOrInitConfig, isCategoryExcluded } from './filterService.js';
import { computeAllTrends } from './trendCalculator.js';
import { syncGoogleTrendsDaily } from './googleTrendsService.js';
import { logger } from '../utils/logger.js';

const RU_STOPWORDS = new Set(['для', 'и', 'с', 'на', 'из', 'в', 'от', 'по', 'без', 'к', 'под']);

function daysSince(dateVal) {
  if (!dateVal) return Infinity;
  return (Date.now() - new Date(dateVal).getTime()) / (1000 * 60 * 60 * 24);
}

/**
 * Generates seed keywords from a category name and frequent words in top product titles.
 */
export function generateSeedKeywords(category, existingProducts = [], maxSeeds = 5) {
  const seeds = [];
  if (category?.nameRu) seeds.push(category.nameRu.toLowerCase());

  const freq = new Map();
  for (const prod of existingProducts.slice(0, 15)) {
    const words = String(prod.titleRu || '')
      .toLowerCase()
      .replace(/[^а-яёa-z0-9\s-]/gi, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !RU_STOPWORDS.has(w));
    for (const w of words) {
      freq.set(w, (freq.get(w) || 0) + 1);
    }
  }

  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxSeeds - 1)
    .map(([w]) => `${category?.nameRu?.toLowerCase() || ''} ${w}`.trim());

  for (const tw of topWords) {
    if (!seeds.includes(tw)) seeds.push(tw);
  }
  return seeds.slice(0, maxSeeds);
}

/**
 * Selects categories due for scanning based on tiered scheduling intervals.
 */
export function selectDueCategories(categories, schedulerSettings, forceAll = false) {
  return categories.filter((cat) => {
    if (isCategoryExcluded(cat)) return false;
    if (forceAll || !cat.lastScannedAt) return true;

    const elapsedDays = daysSince(cat.lastScannedAt);
    if (cat.priority === 'high') {
      return elapsedDays >= (schedulerSettings.highPriorityCategoryIntervalDays || 1);
    }
    if (cat.level >= 2 || cat.priority === 'low') {
      return elapsedDays >= (schedulerSettings.leafCategoryIntervalDays || 7);
    }
    return elapsedDays >= (schedulerSettings.mediumCategoryIntervalDays || 3);
  });
}

async function upsertDailyQuery(rawQuery, textEn, counts) {
  const existing = await Query.findOne({ textRu: rawQuery.textRu });
  const dates = (rawQuery.dailyAppearances || []).map((a) => a.date).sort();
  const firstDate = dates[0] || new Date().toISOString().slice(0, 10);
  const lastDate = dates[dates.length - 1] || firstDate;

  if (!existing) {
    await Query.create({
      textRu: rawQuery.textRu,
      textEn,
      categoryId: rawQuery.categoryId,
      seedKeyword: rawQuery.seedKeyword || '',
      firstSeenAt: firstDate,
      lastSeenAt: lastDate,
      source: rawQuery.source,
      isMock: Boolean(rawQuery.isMock),
      dailyAppearances: rawQuery.dailyAppearances || [],
    });
    counts.queriesSaved += 1;
    return;
  }

  // Merge daily appearances without duplicating dates
  const byDate = new Map(existing.dailyAppearances.map((a) => [a.date, a]));
  for (const app of rawQuery.dailyAppearances || []) {
    byDate.set(app.date, app);
  }
  existing.dailyAppearances = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (textEn && !existing.textEn) existing.textEn = textEn;
  if (firstDate < existing.firstSeenAt) existing.firstSeenAt = firstDate;
  if (lastDate > existing.lastSeenAt) existing.lastSeenAt = lastDate;
  existing.source = rawQuery.source;
  existing.isMock = Boolean(rawQuery.isMock);
  await existing.save();
  counts.queriesSaved += 1;
}

async function upsertDailyProduct(rawProduct, titleEn, counts) {
  const existing = await Product.findOne({ ozonProductId: rawProduct.ozonProductId });
  const dates = (rawProduct.dailySnapshots || []).map((s) => s.date).sort();
  const lastDate = dates[dates.length - 1] || new Date().toISOString().slice(0, 10);

  if (!existing) {
    await Product.create({
      ozonProductId: rawProduct.ozonProductId,
      titleRu: rawProduct.titleRu,
      titleEn,
      categoryId: rawProduct.categoryId,
      url: rawProduct.url || '',
      imageUrl: rawProduct.imageUrl || '',
      sellerName: rawProduct.sellerName || '',
      lastSeenAt: lastDate,
      source: rawProduct.source,
      isMock: Boolean(rawProduct.isMock),
      dailySnapshots: rawProduct.dailySnapshots || [],
    });
    counts.productsSaved += 1;
    return;
  }

  const byDate = new Map(existing.dailySnapshots.map((s) => [s.date, s]));
  for (const snap of rawProduct.dailySnapshots || []) {
    byDate.set(snap.date, snap);
  }
  existing.dailySnapshots = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  if (titleEn && !existing.titleEn) existing.titleEn = titleEn;
  if (lastDate > existing.lastSeenAt) existing.lastSeenAt = lastDate;
  existing.source = rawProduct.source;
  existing.isMock = Boolean(rawProduct.isMock);
  await existing.save();
  counts.productsSaved += 1;
}

/**
 * Executes a full or tiered scan using the active collection adapter (Mock or Live if enabled).
 * Gracefully logs failures/blocks and never crashes the worker.
 */
export async function runScannerJob({
  trigger = 'manual',
  forceMock = false,
  forceAll = false,
  days = 7,
  includeGoogleTrends = trigger === 'cron',
  translatorOverride,
} = {}) {
  const adapters = getActiveCollectionAdapters({ forceMock });
  const config = await getOrInitConfig();

  const runLog = await RunLog.create({
    startedAt: new Date(),
    status: 'running',
    trigger,
    adapterUsed: adapters.mode,
    isMock: adapters.isMock,
  });

  const counts = {
    categoriesScanned: 0,
    queriesSaved: 0,
    productsSaved: 0,
    translatedNew: 0,
    translatedCached: 0,
    skippedExcluded: 0,
    blockedRequests: 0,
    errors: 0,
  };
  const errorMessages = [];

  try {
    // 1. Refresh / ensure category tree
    const existingCount = await Category.countDocuments();
    if (existingCount === 0 || forceAll) {
      const catRes = await adapters.fetchCategoryTree();
      for (const rawCat of catRes.categories || []) {
        const tr = await translateTextCached(rawCat.nameRu, { providerOverride: translatorOverride });
        tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);

        const existingCat = await Category.findOne({ ozonId: rawCat.ozonId });
        if (!existingCat) {
          await Category.create({
            ...rawCat,
            nameEn: tr.translatedText,
          });
        } else {
          // Preserve user's dashboard isExcluded toggle if already in DB
          existingCat.nameRu = rawCat.nameRu;
          if (!existingCat.nameEn) existingCat.nameEn = tr.translatedText;
          existingCat.level = rawCat.level;
          existingCat.path = rawCat.path;
          await existingCat.save();
        }
      }
    }

    const allCategories = await Category.find({});
    const dueCategories = selectDueCategories(allCategories, config.schedulerSettings, forceAll);
    const excludeKeywords = config.excludeKeywords || [];

    // 2. Scan Tracked Niches first (highest priority, daily)
    for (const nicheKeyword of config.trackedNiches || []) {
      try {
        const acRes = await adapters.fetchAutocomplete({
          categoryId: 'tracked-niche',
          seedKeyword: nicheKeyword,
          days,
        });
        for (const q of acRes.suggestions || []) {
          const tr = await translateTextCached(q.textRu, { providerOverride: translatorOverride });
          tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);
          if (findMatchedExcludeKeyword({ textRu: q.textRu, textEn: tr.translatedText }, excludeKeywords)) {
            counts.skippedExcluded += 1;
            continue;
          }
          await upsertDailyQuery(q, tr.translatedText, counts);
        }

        const prodRes = await adapters.fetchProducts({ nicheKeyword, days });
        for (const p of prodRes.products || []) {
          const tr = await translateTextCached(p.titleRu, { providerOverride: translatorOverride });
          tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);
          if (findMatchedExcludeKeyword({ textRu: p.titleRu, textEn: tr.translatedText }, excludeKeywords)) {
            counts.skippedExcluded += 1;
            continue;
          }
          await upsertDailyProduct(p, tr.translatedText, counts);
        }
      } catch (err) {
        if (err?.isBlocked) counts.blockedRequests += 1;
        else counts.errors += 1;
        errorMessages.push(`Niche "${nicheKeyword}": ${err.message}`);
      }
    }

    // 3. Scan due categories
    for (const cat of dueCategories) {
      try {
        const existingProds = await Product.find({ categoryId: cat.ozonId }).limit(15).lean();
        const seeds = generateSeedKeywords(cat, existingProds, config.schedulerSettings?.maxAutocompleteSeedsPerTarget || 5);

        const acRes = await adapters.fetchAutocomplete({
          categoryId: cat.ozonId,
          seedKeyword: seeds[0] || cat.nameRu,
          days,
        });

        for (const q of acRes.suggestions || []) {
          const tr = await translateTextCached(q.textRu, { providerOverride: translatorOverride });
          tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);
          if (findMatchedExcludeKeyword({ textRu: q.textRu, textEn: tr.translatedText }, excludeKeywords)) {
            counts.skippedExcluded += 1;
            continue;
          }
          await upsertDailyQuery(q, tr.translatedText, counts);
        }

        const prodRes = await adapters.fetchProducts({ categoryId: cat.ozonId, days });
        for (const p of prodRes.products || []) {
          const tr = await translateTextCached(p.titleRu, { providerOverride: translatorOverride });
          tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);
          if (findMatchedExcludeKeyword({ textRu: p.titleRu, textEn: tr.translatedText }, excludeKeywords)) {
            counts.skippedExcluded += 1;
            continue;
          }
          await upsertDailyProduct(p, tr.translatedText, counts);
        }

        cat.lastScannedAt = new Date();
        await cat.save();
        counts.categoriesScanned += 1;
      } catch (err) {
        if (err?.isBlocked) {
          counts.blockedRequests += 1;
          errorMessages.push(`Category "${cat.nameRu}" blocked: ${err.message}`);
          break; // Polite stop on anti-bot block
        }
        counts.errors += 1;
        errorMessages.push(`Category "${cat.nameRu}": ${err.message}`);
      }
    }

    runLog.endedAt = new Date();
    runLog.counts = counts;
    runLog.errorMessages = errorMessages;
    runLog.status =
      counts.blockedRequests > 0
        ? 'blocked'
        : counts.errors > 0
          ? 'partial'
          : 'success';

    let gtNote = '';
    if (includeGoogleTrends) {
      try {
        const gtRes = await syncGoogleTrendsDaily({ recompute: false });
        gtNote = ` | GoogleTrends: daily=${gtRes.dailySaved}, interest=${gtRes.interestSaved}`;
        if (gtRes.errors?.length) {
          errorMessages.push(...gtRes.errors);
          runLog.errorMessages = errorMessages;
        }
      } catch (gtErr) {
        logger.warn('Google Trends sync inside scanner failed', { error: gtErr.message });
      }
    }

    // Recompute daily trend & opportunity estimates after scan
    try {
      const trendSummary = await computeAllTrends();
      runLog.notes = `Trends computed for ${trendSummary.date} (${trendSummary.totalWritten} entries).${gtNote}`;
    } catch (trendErr) {
      logger.warn('Trend calculation after scan failed', { error: trendErr.message });
    }

    await runLog.save();

    logger.info(`Scanner job finished (${runLog.status})`, counts);
    return runLog;
  } catch (fatalErr) {
    runLog.endedAt = new Date();
    runLog.status = 'failed';
    runLog.errorMessages = [...errorMessages, fatalErr.message];
    runLog.counts = counts;
    await runLog.save();
    logger.error('Scanner job failed', { error: fatalErr.message });
    return runLog;
  }
}
