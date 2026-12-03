import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { Trend } from '../models/Trend.js';
import { GoogleTrendDaily } from '../models/GoogleTrendDaily.js';
import { GoogleTrendInterest } from '../models/GoogleTrendInterest.js';
import { DATA_SOURCES, DEFAULT_TREND_WEIGHTS, GOOGLE_TRENDS_LABEL } from '../config/constants.js';
import { findMatchedExcludeKeyword, getOrInitConfig, isCategoryExcluded } from './filterService.js';

const ESTIMATE_DISCLAIMER =
  'Estimated relative index from observed snapshots/imports (no exact Ozon search volume).';

export function round1(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function daysBetweenDates(dateStrA, dateStrB) {
  const a = new Date(`${dateStrA}T00:00:00Z`).getTime();
  const b = new Date(`${dateStrB}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

function addDays(dateStr, deltaDays) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function dedupeAndSortByDate(entries, minDate, maxDate) {
  const byDate = new Map();
  for (const item of entries || []) {
    if (!item?.date) continue;
    if (minDate && item.date < minDate) continue;
    if (maxDate && item.date > maxDate) continue;
    byDate.set(item.date, item);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Pure Rising Query scorer.
 * Returns status='insufficient_data' (score: null) when < 2 dated observations exist.
 */
export function scoreQuery(queryDoc, weights = DEFAULT_TREND_WEIGHTS, { targetDate, lookbackDays = 7 } = {}) {
  const allSorted = dedupeAndSortByDate(queryDoc.dailyAppearances || []);
  const effectiveTarget = targetDate || allSorted[allSorted.length - 1]?.date || new Date().toISOString().slice(0, 10);
  const windowStart = addDays(effectiveTarget, -(lookbackDays - 1));
  const series = dedupeAndSortByDate(queryDoc.dailyAppearances || [], windowStart, effectiveTarget);

  if (series.length < 2) {
    const latest = series[0] || allSorted[allSorted.length - 1] || null;
    return {
      status: 'insufficient_data',
      lowConfidence: false,
      score: null,
      scoreLabel: 'ESTIMATE (insufficient data)',
      delta: null,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(queryDoc.isMock),
      source: queryDoc.source,
      details: {
        reason: 'insufficient data',
        message: 'Fewer than 2 days of observations in lookback window.',
        observationsCount: series.length,
        latestPosition: latest?.position ?? null,
        latestDate: latest?.date ?? null,
        firstSeenAt: queryDoc.firstSeenAt || null,
      },
    };
  }

  const first = series[0];
  const latest = series[series.length - 1];
  const daysSpan = Math.max(1, daysBetweenDates(first.date, latest.date));
  const missingDays = Math.max(0, daysSpan + 1 - series.length);

  const minShows = weights.minShowsForGrowth ?? 100;
  const hasVolumeBaseline =
    typeof first.popularityHint === 'number' && typeof latest.popularityHint === 'number';
  if (hasVolumeBaseline && first.popularityHint < minShows) {
    return {
      status: 'low_confidence',
      lowConfidence: true,
      score: null,
      scoreLabel: 'ESTIMATE (low confidence)',
      delta: null,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(queryDoc.isMock),
      source: queryDoc.source,
      details: {
        reason: 'low confidence',
        message: `Baseline search shows (${first.popularityHint}) is below minimum threshold (${minShows}).`,
        minShowsForGrowth: minShows,
        earliestShows: first.popularityHint,
        latestShows: latest.popularityHint,
        volumeDeltaPct: null,
        earliestDate: first.date,
        latestDate: latest.date,
        earliestPosition: first.position,
        latestPosition: latest.position,
        observationsCount: series.length,
        missingDays,
        firstSeenAt: queryDoc.firstSeenAt,
      },
    };
  }

  // Positive rankImprovement means query moved UP toward rank #1
  const rankImprovement = first.position - latest.position;
  const consistency = series.length / Math.max(1, lookbackDays);

  const ageDays = queryDoc.firstSeenAt ? daysBetweenDates(queryDoc.firstSeenAt, effectiveTarget) : 999;
  const isNew = ageDays <= (weights.newQueryDaysThreshold ?? 7);
  const freshnessFactor = isNew ? 1 : 0;

  let volumeDeltaPct = 0;
  if (hasVolumeBaseline) {
    const diff = latest.popularityHint - first.popularityHint;
    volumeDeltaPct =
      first.popularityHint > 0
        ? (diff / first.popularityHint) * 100
        : diff > 0
          ? 100
          : 0;
  }

  const rawScore =
    (weights.queryRankClimb ?? 5.0) * rankImprovement +
    (weights.queryConsistency ?? 1.5) * (consistency * 10) +
    (weights.queryFreshness ?? 2.0) * (freshnessFactor * 10) +
    (weights.queryVolumeDelta ?? 1.0) * clamp(volumeDeltaPct / 10, -10, 20);

  const boundedScore = round1(clamp(rawScore, 0, 100));

  return {
    status: 'computed',
    lowConfidence: false,
    score: boundedScore,
    scoreLabel: 'ESTIMATE',
    delta: rankImprovement,
    isEstimated: true,
    estimateDisclaimer: ESTIMATE_DISCLAIMER,
    isMock: Boolean(queryDoc.isMock),
    source: queryDoc.source,
    details: {
      earliestDate: first.date,
      latestDate: latest.date,
      earliestPosition: first.position,
      latestPosition: latest.position,
      daysSpan,
      observationsCount: series.length,
      missingDays,
      consistencyPct: Math.round(consistency * 100),
      isNew,
      volumeDeltaPct: hasVolumeBaseline ? round1(volumeDeltaPct) : null,
      popularityHintLatest: latest.popularityHint ?? null,
      firstSeenAt: queryDoc.firstSeenAt,
    },
  };
}

/**
 * Pure Rising Product scorer (reviews growth proxy + rank climb), bounded 0-100.
 * Returns status='insufficient_data' (score: null) when < 2 snapshots exist.
 * Returns status='low_confidence' (score: null) when baseline reviews < minReviewsForGrowth.
 */
export function scoreProduct(productDoc, weights = DEFAULT_TREND_WEIGHTS, { targetDate, lookbackDays = 7 } = {}) {
  const allSorted = dedupeAndSortByDate(productDoc.dailySnapshots || []);
  const effectiveTarget = targetDate || allSorted[allSorted.length - 1]?.date || new Date().toISOString().slice(0, 10);
  const windowStart = addDays(effectiveTarget, -(lookbackDays - 1));
  const series = dedupeAndSortByDate(productDoc.dailySnapshots || [], windowStart, effectiveTarget);

  if (series.length < 2) {
    const latest = series[0] || allSorted[allSorted.length - 1] || null;
    return {
      status: 'insufficient_data',
      lowConfidence: false,
      score: null,
      scoreLabel: 'ESTIMATE (insufficient data)',
      delta: null,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(productDoc.isMock),
      source: productDoc.source,
      details: {
        reason: 'insufficient data',
        message: 'Fewer than 2 days of product snapshots in lookback window.',
        snapshotsCount: series.length,
        latestPrice: latest?.price ?? null,
        latestRating: latest?.rating ?? null,
        latestReviewsCount: latest?.reviewsCount ?? null,
        latestPosition: latest?.position ?? null,
        url: productDoc.url,
        imageUrl: productDoc.imageUrl,
        sellerName: productDoc.sellerName || '',
      },
    };
  }

  const first = series[0];
  const latest = series[series.length - 1];
  const daysSpan = Math.max(1, daysBetweenDates(first.date, latest.date));
  const missingDays = Math.max(0, daysSpan + 1 - series.length);

  const earliestReviews = first.reviewsCount || 0;
  const latestReviews = latest.reviewsCount || 0;
  const reviewsDelta = latestReviews - earliestReviews;
  const reviewsPerDay = reviewsDelta / daysSpan;
  const minReviews = weights.minReviewsForGrowth ?? 20;

  // Minimum baseline check: avoid noisy/misleading growth % when starting reviews are too small
  if (earliestReviews < minReviews) {
    return {
      status: 'low_confidence',
      lowConfidence: true,
      score: null,
      scoreLabel: 'ESTIMATE (low confidence)',
      delta: reviewsDelta,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(productDoc.isMock),
      source: productDoc.source,
      details: {
        reason: 'low confidence',
        message: `Baseline reviews (${earliestReviews}) is below minimum threshold (${minReviews}).`,
        minReviewsForGrowth: minReviews,
        earliestDate: first.date,
        latestDate: latest.date,
        daysSpan,
        snapshotsCount: series.length,
        missingDays,
        earliestPosition: first.position,
        latestPosition: latest.position,
        rankImprovement: (first.position || 0) - (latest.position || 0),
        earliestReviews,
        latestReviews,
        reviewsDelta,
        reviewsPerDay: round1(reviewsPerDay),
        reviewsGrowthPct: null,
        latestPrice: latest.price,
        latestRating: latest.rating,
        url: productDoc.url,
        imageUrl: productDoc.imageUrl,
        sellerName: productDoc.sellerName || '',
      },
    };
  }

  // Division-by-zero safe percentage calculation
  const reviewsGrowthPct =
    earliestReviews > 0
      ? (reviewsDelta / earliestReviews) * 100
      : reviewsDelta > 0
        ? 100
        : 0;

  const rankImprovement = (first.position || 0) - (latest.position || 0);
  const ratingBonus = (latest.rating || 0) >= 4.5 ? (latest.rating - 4.0) * 10 : 0;

  const rawScore =
    (weights.productReviewsVelocity ?? 3.0) * clamp(reviewsPerDay, 0, 10) +
    (weights.productReviewsPct ?? 0.25) * clamp(reviewsGrowthPct, -50, 100) +
    (weights.productRankClimb ?? 4.0) * clamp(rankImprovement, -10, 10) +
    (weights.productRatingBonus ?? 1.5) * ratingBonus;

  const boundedScore = round1(clamp(rawScore, 0, 100));

  return {
    status: 'computed',
    lowConfidence: false,
    score: boundedScore,
    scoreLabel: 'ESTIMATE',
    delta: reviewsDelta,
    isEstimated: true,
    estimateDisclaimer: ESTIMATE_DISCLAIMER,
    isMock: Boolean(productDoc.isMock),
    source: productDoc.source,
    details: {
      earliestDate: first.date,
      latestDate: latest.date,
      daysSpan,
      snapshotsCount: series.length,
      missingDays,
      earliestPosition: first.position,
      latestPosition: latest.position,
      rankImprovement,
      earliestReviews,
      latestReviews,
      reviewsDelta,
      reviewsPerDay: round1(reviewsPerDay),
      reviewsGrowthPct: round1(reviewsGrowthPct),
      latestPrice: latest.price,
      latestRating: latest.rating,
      url: productDoc.url,
      imageUrl: productDoc.imageUrl,
      sellerName: productDoc.sellerName || '',
    },
  };
}

/**
 * Pure Category Heat scorer aggregating computed queries + products in a category.
 */
export function scoreCategoryHeat(categoryDoc, computedQueries = [], computedProducts = [], weights = DEFAULT_TREND_WEIGHTS) {
  const validQueries = computedQueries.filter((q) => q.status === 'computed' && q.score !== null);
  const validProducts = computedProducts.filter((p) => p.status === 'computed' && p.score !== null);

  if (validQueries.length === 0 && validProducts.length === 0) {
    return {
      status: 'insufficient_data',
      score: null,
      scoreLabel: 'ESTIMATE (insufficient data)',
      delta: null,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(categoryDoc.isMock),
      source: categoryDoc.source || 'mixed',
      details: {
        reason: 'insufficient data',
        message: 'Need at least 2 days of query or product snapshots in this category.',
        computedQueriesCount: 0,
        computedProductsCount: 0,
      },
    };
  }

  const topQ = validQueries
    .map((q) => Math.max(0, q.score))
    .sort((a, b) => b - a)
    .slice(0, 5);
  const topP = validProducts
    .map((p) => Math.max(0, p.score))
    .sort((a, b) => b - a)
    .slice(0, 5);

  const avgQueryScore = topQ.length > 0 ? topQ.reduce((s, v) => s + v, 0) / topQ.length : 0;
  const avgProductScore = topP.length > 0 ? topP.reduce((s, v) => s + v, 0) / topP.length : 0;

  const risingQueriesCount = validQueries.filter((q) => (q.delta ?? 0) > 0).length;
  const risingProductsCount = validProducts.filter((p) => (p.delta ?? 0) > 0).length;
  const risingBreadth = risingQueriesCount + risingProductsCount;

  const heatScore = clamp(
    (weights.categoryQueryHeat ?? 0.45) * avgQueryScore +
      (weights.categoryProductHeat ?? 0.45) * avgProductScore +
      (weights.categoryBreadth ?? 2.5) * risingBreadth,
    0,
    100
  );

  const anyMock =
    validQueries.some((q) => q.isMock) ||
    validProducts.some((p) => p.isMock) ||
    (validQueries.length === 0 && validProducts.length === 0 && Boolean(categoryDoc.isMock));

  return {
    status: 'computed',
    lowConfidence: false,
    score: round1(heatScore),
    scoreLabel: 'ESTIMATE',
    delta: risingBreadth,
    isEstimated: true,
    estimateDisclaimer: ESTIMATE_DISCLAIMER,
    isMock: anyMock,
    source: anyMock ? 'mock' : 'real',
    details: {
      avgQueryScore: round1(avgQueryScore),
      avgProductScore: round1(avgProductScore),
      risingQueriesCount,
      risingProductsCount,
      computedQueriesCount: validQueries.length,
      computedProductsCount: validProducts.length,
    },
  };
}

/**
 * Pure Opportunity scorer: high estimated demand + low estimated competition.
 */
export function scoreOpportunity(categoryDoc, heatResult, computedProducts = [], weights = DEFAULT_TREND_WEIGHTS) {
  if (!heatResult || heatResult.status === 'insufficient_data' || heatResult.score === null) {
    return {
      status: 'insufficient_data',
      score: null,
      scoreLabel: 'ESTIMATE (insufficient data)',
      delta: null,
      isEstimated: true,
      estimateDisclaimer: ESTIMATE_DISCLAIMER,
      isMock: Boolean(categoryDoc.isMock),
      source: categoryDoc.source || 'mixed',
      details: {
        reason: 'insufficient data',
        message: 'Insufficient multi-day demand data to evaluate opportunity.',
      },
    };
  }

  const validProducts = computedProducts.filter((p) => p.status === 'computed');
  const totalProducts = validProducts.length;
  const highReviewThreshold = weights.highReviewThreshold ?? 500;

  const reviewsList = validProducts.map((p) => p.details?.latestReviews ?? 0);
  const highReviewCount = reviewsList.filter((r) => r >= highReviewThreshold).length;
  const highReviewShare = totalProducts > 0 ? highReviewCount / totalProducts : 0;

  const avgReviews =
    totalProducts > 0 ? reviewsList.reduce((s, r) => s + r, 0) / totalProducts : 0;
  const logReviewsFactor = clamp(Math.log10(1 + avgReviews) / 4, 0, 1);

  const top10 = [...validProducts]
    .sort((a, b) => (a.details?.latestPosition ?? 99) - (b.details?.latestPosition ?? 99))
    .slice(0, 10);
  const establishedTopCount = top10.filter(
    (p) => (p.details?.latestReviews ?? 0) >= highReviewThreshold
  ).length;
  const establishedTopShare = top10.length > 0 ? establishedTopCount / top10.length : 0;

  const compWeightSum = Math.max(
    0.0001,
    (weights.compHighReviewShare ?? 0.45) +
      (weights.compLogReviews ?? 0.35) +
      (weights.compTopEstablishedShare ?? 0.2)
  );
  const competitionIndex =
    (((weights.compHighReviewShare ?? 0.45) * highReviewShare +
      (weights.compLogReviews ?? 0.35) * logReviewsFactor +
      (weights.compTopEstablishedShare ?? 0.2) * establishedTopShare) /
      compWeightSum) *
    100;

  const demandIndex = clamp(heatResult.score, 0, 100);
  const oppScore = clamp(
    (weights.opportunityDemand ?? 1.0) * demandIndex -
      (weights.opportunityCompetitionPenalty ?? 0.65) * competitionIndex,
    0,
    100
  );

  const uniqueSellers = new Set(
    validProducts.map((p) => p.details?.sellerName).filter(Boolean)
  ).size;

  const explanationParts = [];
  if (demandIndex >= 25) explanationParts.push(`Strong estimated demand (${round1(demandIndex)}/100)`);
  else explanationParts.push(`Moderate estimated demand (${round1(demandIndex)}/100)`);

  if (highReviewCount === 0) {
    explanationParts.push(`0 products above ${highReviewThreshold} reviews (low incumbent lock-in)`);
  } else {
    explanationParts.push(`${highReviewCount}/${totalProducts} products have >=${highReviewThreshold} reviews`);
  }

  return {
    status: 'computed',
    lowConfidence: false,
    score: round1(oppScore),
    scoreLabel: 'ESTIMATE',
    delta: round1(demandIndex - competitionIndex),
    isEstimated: true,
    estimateDisclaimer: ESTIMATE_DISCLAIMER,
    isMock: Boolean(heatResult.isMock),
    source: heatResult.source,
    details: {
      demandIndex: round1(demandIndex),
      competitionIndex: round1(competitionIndex),
      highReviewThreshold,
      highReviewCount,
      totalProducts,
      avgReviews: Math.round(avgReviews),
      establishedTopCount,
      uniqueSellers,
      explanation: explanationParts.join('; '),
    },
  };
}

/**
 * Computes and upserts daily trends for all non-excluded queries, products,
 * categories, and opportunities in MongoDB using Config.trendWeights.
 */
export async function computeAllTrends({ targetDate, lookbackDays = 7 } = {}) {
  const config = await getOrInitConfig();
  const weights = {
    ...DEFAULT_TREND_WEIGHTS,
    ...(config.trendWeights?.toObject?.() || config.trendWeights || {}),
  };
  const excludeKeywords = config.excludeKeywords || [];

  const [categories, queries, products, gtDaily, gtInterests] = await Promise.all([
    Category.find({}).lean(),
    Query.find({}).lean(),
    Product.find({}).lean(),
    GoogleTrendDaily.find({}).sort({ date: -1 }).limit(100).lean(),
    GoogleTrendInterest.find({}).sort({ fetchedDate: -1 }).limit(200).lean(),
  ]);

  const categoryById = new Map(categories.map((c) => [c.ozonId, c]));

  // Determine effective date from latest observed data if not explicitly passed
  let effectiveDate = targetDate;
  if (!effectiveDate) {
    const latestQueryDate = queries.reduce((max, q) => (q.lastSeenAt > max ? q.lastSeenAt : max), '');
    const latestProdDate = products.reduce((max, p) => (p.lastSeenAt > max ? p.lastSeenAt : max), '');
    const latestGtDate = gtDaily[0]?.date || gtInterests[0]?.fetchedDate || '';
    effectiveDate =
      [latestQueryDate, latestProdDate, latestGtDate].filter(Boolean).sort().pop() ||
      new Date().toISOString().slice(0, 10);
  }

  const bulkOps = [];
  const computedQueriesByCat = new Map();
  const computedProductsByCat = new Map();

  // 1. Queries
  for (const q of queries) {
    const cat = q.categoryId ? categoryById.get(q.categoryId) : null;
    if (cat && isCategoryExcluded(cat)) continue;
    if (findMatchedExcludeKeyword({ textRu: q.textRu, textEn: q.textEn }, excludeKeywords)) continue;

    const scored = scoreQuery(q, weights, { targetDate: effectiveDate, lookbackDays });
    if (q.categoryId) {
      if (!computedQueriesByCat.has(q.categoryId)) computedQueriesByCat.set(q.categoryId, []);
      computedQueriesByCat.get(q.categoryId).push(scored);
    }

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'query', refId: q.textRu },
        update: {
          $set: {
            date: effectiveDate,
            type: 'query',
            refId: q.textRu,
            categoryId: q.categoryId || null,
            labelRu: q.textRu,
            labelEn: q.textEn || q.textRu,
            ...scored,
          },
        },
        upsert: true,
      },
    });
  }

  // 2. Products
  for (const p of products) {
    const cat = p.categoryId ? categoryById.get(p.categoryId) : null;
    if (cat && isCategoryExcluded(cat)) continue;
    if (findMatchedExcludeKeyword({ textRu: p.titleRu, textEn: p.titleEn }, excludeKeywords)) continue;

    const scored = scoreProduct(p, weights, { targetDate: effectiveDate, lookbackDays });
    if (p.categoryId) {
      if (!computedProductsByCat.has(p.categoryId)) computedProductsByCat.set(p.categoryId, []);
      computedProductsByCat.get(p.categoryId).push(scored);
    }

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'product', refId: p.ozonProductId },
        update: {
          $set: {
            date: effectiveDate,
            type: 'product',
            refId: p.ozonProductId,
            categoryId: p.categoryId || null,
            labelRu: p.titleRu,
            labelEn: p.titleEn || p.titleRu,
            ...scored,
          },
        },
        upsert: true,
      },
    });
  }

  // 3. Category Heat & 4. Opportunity Score (roll up child categories into parent roots too)
  const childrenByParent = new Map();
  for (const c of categories) {
    if (c.parentId) {
      if (!childrenByParent.has(c.parentId)) childrenByParent.set(c.parentId, []);
      childrenByParent.get(c.parentId).push(c.ozonId);
    }
  }

  let categoriesComputed = 0;
  let opportunitiesComputed = 0;

  for (const cat of categories) {
    if (isCategoryExcluded(cat)) continue;

    const childIds = childrenByParent.get(cat.ozonId) || [];
    const targetIds = [cat.ozonId, ...childIds];
    const catQueries = targetIds.flatMap((id) => computedQueriesByCat.get(id) || []);
    const catProducts = targetIds.flatMap((id) => computedProductsByCat.get(id) || []);

    const heat = scoreCategoryHeat(cat, catQueries, catProducts, weights);
    const opp = scoreOpportunity(cat, heat, catProducts, weights);

    if (heat.status === 'computed') categoriesComputed += 1;
    if (opp.status === 'computed') opportunitiesComputed += 1;

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'category', refId: cat.ozonId },
        update: {
          $set: {
            date: effectiveDate,
            type: 'category',
            refId: cat.ozonId,
            categoryId: cat.ozonId,
            labelRu: cat.nameRu,
            labelEn: cat.nameEn || cat.nameRu,
            ...heat,
          },
        },
        upsert: true,
      },
    });

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'opportunity', refId: cat.ozonId },
        update: {
          $set: {
            date: effectiveDate,
            type: 'opportunity',
            refId: cat.ozonId,
            categoryId: cat.ozonId,
            labelRu: cat.nameRu,
            labelEn: cat.nameEn || cat.nameRu,
            ...opp,
          },
        },
        upsert: true,
      },
    });
  }

  // 5. Google Trends RU signals (source = "google_trends", isMock = false)
  const latestInterestByKeyword = new Map();
  for (const row of gtInterests) {
    if (!latestInterestByKeyword.has(row.keyword)) {
      latestInterestByKeyword.set(row.keyword, {});
    }
    const bucket = latestInterestByKeyword.get(row.keyword);
    if (!bucket[row.window]) bucket[row.window] = row;
  }

  for (const [kw, windows] of latestInterestByKeyword.entries()) {
    const w7 = windows['7d'];
    const w90 = windows['90d'];
    const primary = w7 || w90;
    if (!primary) continue;

    if (findMatchedExcludeKeyword({ textRu: kw, textEn: primary.keywordEn }, excludeKeywords)) {
      continue;
    }

    const pts = primary.points || [];
    const hasEnoughPoints = pts.length >= 2 && primary.latestValue !== null;
    const score = hasEnoughPoints ? round1(clamp(primary.latestValue, 0, 100)) : null;

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'query', refId: `gt:${kw}` },
        update: {
          $set: {
            date: effectiveDate,
            type: 'query',
            refId: `gt:${kw}`,
            categoryId: null,
            labelRu: kw,
            labelEn: primary.keywordEn || 'translation unavailable',
            status: hasEnoughPoints ? 'computed' : 'insufficient_data',
            lowConfidence: false,
            score,
            scoreLabel: GOOGLE_TRENDS_LABEL,
            delta: primary.delta,
            isEstimated: true,
            estimateDisclaimer: GOOGLE_TRENDS_LABEL,
            source: DATA_SOURCES.GOOGLE_TRENDS,
            isMock: false,
            details: {
              signalType: 'interest_over_time',
              geo: 'RU',
              latestValue7d: w7?.latestValue ?? null,
              delta7d: w7?.delta ?? null,
              latestValue90d: w90?.latestValue ?? null,
              delta90d: w90?.delta ?? null,
              firstSeenAt: primary.fetchedDate,
              pointsCount: pts.length,
            },
          },
        },
        upsert: true,
      },
    });
  }

  for (const item of gtDaily.filter((d) => d.date === effectiveDate).slice(0, 20)) {
    if (findMatchedExcludeKeyword({ textRu: item.titleRu, textEn: item.titleEn }, excludeKeywords)) {
      continue;
    }
    const numericTraffic = Number.parseInt(String(item.approxTraffic || '').replace(/[^\d]/g, ''), 10);
    // Relative normalized 0-100 score from RSS position/traffic without pretending exact search volume
    const relScore = Number.isFinite(numericTraffic) && numericTraffic > 0
      ? round1(clamp(Math.log10(numericTraffic) * 20, 15, 100))
      : 50;

    bulkOps.push({
      updateOne: {
        filter: { date: effectiveDate, type: 'query', refId: `gt-rss:${item.titleRu}` },
        update: {
          $set: {
            date: effectiveDate,
            type: 'query',
            refId: `gt-rss:${item.titleRu}`,
            categoryId: null,
            labelRu: item.titleRu,
            labelEn: item.titleEn || 'translation unavailable',
            status: 'computed',
            lowConfidence: false,
            score: relScore,
            scoreLabel: GOOGLE_TRENDS_LABEL,
            delta: null,
            isEstimated: true,
            estimateDisclaimer: GOOGLE_TRENDS_LABEL,
            source: DATA_SOURCES.GOOGLE_TRENDS,
            isMock: false,
            details: {
              signalType: 'daily_rss',
              geo: 'RU',
              approxTraffic: item.approxTraffic || '',
              pubDate: item.pubDate || '',
              relatedNewsLinks: item.relatedNewsLinks || [],
              firstSeenAt: item.date,
            },
          },
        },
        upsert: true,
      },
    });
  }

  if (bulkOps.length > 0) {
    await Trend.bulkWrite(bulkOps, { ordered: false });
  }

  return {
    date: effectiveDate,
    lookbackDays,
    totalWritten: bulkOps.length,
    categoriesComputed,
    opportunitiesComputed,
    weightsUsed: weights,
  };
}
