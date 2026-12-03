import { Trend } from '../models/Trend.js';
import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { GoogleTrendInterest } from '../models/GoogleTrendInterest.js';
import { computeAllTrends, scoreQuery, scoreProduct } from '../services/trendCalculator.js';
import { getOrInitConfig } from '../services/filterService.js';
import { DEFAULT_TREND_WEIGHTS, GOOGLE_TRENDS_LABEL } from '../config/constants.js';

const ESTIMATE_NOTICE =
  'All trend, heat, and opportunity scores are ESTIMATES (no exact Ozon search volume).';

function serializeTrendItem(doc, categoryMap) {
  const cat = doc.categoryId ? categoryMap.get(doc.categoryId) : null;
  const isInsufficient = doc.status === 'insufficient_data';
  const isLowConfidence = doc.status === 'low_confidence' || Boolean(doc.lowConfidence);
  const noNumericScore = isInsufficient || isLowConfidence || doc.score === null;
  const scoreDisplay = isInsufficient
    ? 'insufficient data'
    : isLowConfidence
      ? 'low confidence'
      : `${doc.score}/100 (ESTIMATE)`;

  return {
    id: doc._id,
    date: doc.date,
    type: doc.type,
    refId: doc.refId,
    categoryId: doc.categoryId,
    categoryNameRu: cat?.nameRu || '',
    categoryNameEn: cat?.nameEn || '',
    labelRu: doc.labelRu,
    labelEn: doc.labelEn,
    status: doc.status,
    lowConfidence: isLowConfidence,
    score: noNumericScore ? null : doc.score,
    scoreDisplay,
    scoreLabel: doc.scoreLabel || 'ESTIMATE',
    delta: isInsufficient ? null : doc.delta,
    isEstimated: true,
    estimateDisclaimer: doc.estimateDisclaimer || ESTIMATE_NOTICE,
    source: doc.source,
    isMock: Boolean(doc.isMock),
    details: doc.details || {},
  };
}

async function resolveLatestTrendDate(requestedDate) {
  if (requestedDate) return requestedDate;
  const latest = await Trend.findOne({}).sort({ date: -1 }).select('date').lean();
  return latest?.date || new Date().toISOString().slice(0, 10);
}

async function queryTrendList(type, queryParams = {}) {
  const {
    date,
    dateFrom,
    dateTo,
    categoryId,
    search,
    source,
    isMock,
    includeInsufficient = 'true',
    sort = 'score_desc',
    limit = 100,
  } = queryParams;

  const filter = { type };
  if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) filter.date.$gte = dateFrom;
    if (dateTo) filter.date.$lte = dateTo;
  } else {
    filter.date = await resolveLatestTrendDate(date);
  }

  if (categoryId) filter.categoryId = categoryId;
  if (source) filter.source = source;
  if (isMock === 'true' || isMock === 'false') filter.isMock = isMock === 'true';
  if (includeInsufficient === 'false') filter.status = 'computed';
  if (search) {
    filter.$or = [
      { labelRu: new RegExp(search, 'i') },
      { labelEn: new RegExp(search, 'i') },
    ];
  }

  let sortObj = { status: 1, score: -1 };
  if (sort === 'score_asc') sortObj = { status: 1, score: 1 };
  else if (sort === 'delta_desc') sortObj = { status: 1, delta: -1 };
  else if (sort === 'date_desc') sortObj = { date: -1, score: -1 };

  const [docs, categories] = await Promise.all([
    Trend.find(filter)
      .sort(sortObj)
      .limit(Math.min(500, Number(limit) || 100))
      .lean(),
    Category.find({}).select('ozonId nameRu nameEn').lean(),
  ]);

  const categoryMap = new Map(categories.map((c) => [c.ozonId, c]));
  const items = docs.map((d) => serializeTrendItem(d, categoryMap));

  return {
    date: typeof filter.date === 'string' ? filter.date : null,
    isEstimated: true,
    estimateNotice: ESTIMATE_NOTICE,
    hasMockData: items.some((i) => i.isMock),
    total: items.length,
    items,
  };
}

export async function getTrendsOverview(req, res, next) {
  try {
    const date = await resolveLatestTrendDate(req.query.date);
    const { isMock } = req.query;

    const [categoriesRes, queriesRes, productsRes, opportunitiesRes] = await Promise.all([
      queryTrendList('category', { date, isMock, includeInsufficient: 'false', limit: 8 }),
      queryTrendList('query', { date, isMock, includeInsufficient: 'false', limit: 10 }),
      queryTrendList('product', { date, isMock, includeInsufficient: 'false', limit: 10 }),
      queryTrendList('opportunity', { date, isMock, includeInsufficient: 'false', limit: 8 }),
    ]);

    res.json({
      date,
      isEstimated: true,
      estimateNotice: ESTIMATE_NOTICE,
      hasMockData:
        categoriesRes.hasMockData ||
        queriesRes.hasMockData ||
        productsRes.hasMockData ||
        opportunitiesRes.hasMockData,
      hottestCategories: categoriesRes.items,
      topRisingQueries: queriesRes.items,
      topDemandingProducts: productsRes.items,
      topOpportunities: opportunitiesRes.items,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRisingQueries(req, res, next) {
  try {
    res.json(await queryTrendList('query', req.query));
  } catch (err) {
    next(err);
  }
}

export async function getRisingProducts(req, res, next) {
  try {
    const result = await queryTrendList('product', req.query);
    const ids = result.items.map((i) => i.refId);
    if (ids.length > 0) {
      const prods = await Product.find({ ozonProductId: { $in: ids } })
        .select('ozonProductId dailySnapshots url imageUrl sellerName')
        .lean();
      const map = new Map(prods.map((p) => [p.ozonProductId, p]));
      result.items = result.items.map((item) => ({
        ...item,
        snapshots: map.get(item.refId)?.dailySnapshots || [],
      }));
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getCategoryHeat(req, res, next) {
  try {
    res.json(await queryTrendList('category', req.query));
  } catch (err) {
    next(err);
  }
}

export async function getOpportunities(req, res, next) {
  try {
    res.json(await queryTrendList('opportunity', req.query));
  } catch (err) {
    next(err);
  }
}

export async function getTrackedNichesSummary(req, res, next) {
  try {
    const { isMock } = req.query;
    const config = await getOrInitConfig();
    const niches = config.trackedNiches || [];
    const summaries = await Promise.all(
      niches.map((kw) => buildNicheHistoryPayload(kw, config, { isMock }))
    );
    res.json({
      isEstimated: true,
      estimateNotice: ESTIMATE_NOTICE,
      hasMockData: summaries.some((s) => s.isMock),
      niches: summaries,
    });
  } catch (err) {
    next(err);
  }
}

export async function getTrackedNicheHistory(req, res, next) {
  try {
    const keyword = decodeURIComponent(req.params.keyword || '').trim();
    if (!keyword) return res.status(400).json({ error: 'Niche keyword is required' });
    const config = await getOrInitConfig();
    const payload = await buildNicheHistoryPayload(keyword, config, { isMock: req.query.isMock });
    res.json(payload);
  } catch (err) {
    next(err);
  }
}

async function buildNicheHistoryPayload(keyword, config, { isMock } = {}) {
  const weights = {
    ...DEFAULT_TREND_WEIGHTS,
    ...(config.trendWeights?.toObject?.() || config.trendWeights || {}),
  };
  const tokens = keyword.split(/\s+/).filter(Boolean);
  const pattern = new RegExp(tokens[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || keyword, 'i');
  const mockFilter = isMock === 'true' || isMock === 'false' ? { isMock: isMock === 'true' } : {};

  const [matchingQueries, matchingProducts, gt7d, gt90d] = await Promise.all([
    Query.find({ ...mockFilter, $or: [{ textRu: pattern }, { textEn: pattern }, { seedKeyword: pattern }] }).lean(),
    Product.find({ ...mockFilter, $or: [{ titleRu: pattern }, { titleEn: pattern }] }).lean(),
    GoogleTrendInterest.findOne({ keyword, window: '7d' }).sort({ fetchedDate: -1 }).lean(),
    GoogleTrendInterest.findOne({ keyword, window: '90d' }).sort({ fetchedDate: -1 }).lean(),
  ]);

  const dateMap = new Map();
  for (const q of matchingQueries) {
    for (const app of q.dailyAppearances || []) {
      if (!dateMap.has(app.date)) {
        dateMap.set(app.date, { date: app.date, queryCount: 0, positions: [], totalReviews: 0, productCount: 0 });
      }
      const bucket = dateMap.get(app.date);
      bucket.queryCount += 1;
      bucket.positions.push(app.position);
    }
  }
  for (const p of matchingProducts) {
    for (const snap of p.dailySnapshots || []) {
      if (!dateMap.has(snap.date)) {
        dateMap.set(snap.date, { date: snap.date, queryCount: 0, positions: [], totalReviews: 0, productCount: 0 });
      }
      const bucket = dateMap.get(snap.date);
      bucket.productCount += 1;
      bucket.totalReviews += snap.reviewsCount || 0;
    }
  }

  const history = [...dateMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => ({
      date: b.date,
      queryCount: b.queryCount,
      avgQueryPosition:
        b.positions.length > 0
          ? Math.round((b.positions.reduce((s, v) => s + v, 0) / b.positions.length) * 10) / 10
          : null,
      productCount: b.productCount,
      totalReviews: b.totalReviews,
    }));

  const scoredQueries = matchingQueries.map((q) => ({
    textRu: q.textRu,
    textEn: q.textEn,
    ...scoreQuery(q, weights),
  }));
  const scoredProducts = matchingProducts.map((p) => ({
    ozonProductId: p.ozonProductId,
    titleRu: p.titleRu,
    titleEn: p.titleEn,
    ...scoreProduct(p, weights),
  }));

  const hasMock =
    matchingQueries.some((q) => q.isMock) || matchingProducts.some((p) => p.isMock);

  return {
    keyword,
    isEstimated: true,
    estimateNotice: ESTIMATE_NOTICE,
    isMock: hasMock,
    status: history.length >= 2 ? 'computed' : 'insufficient_data',
    daysAvailable: history.length,
    history,
    queries: scoredQueries,
    products: scoredProducts,
    googleTrends: {
      source: 'google_trends',
      isMock: false,
      label: GOOGLE_TRENDS_LABEL,
      window7d: gt7d
        ? { fetchedDate: gt7d.fetchedDate, latestValue: gt7d.latestValue, delta: gt7d.delta, points: gt7d.points }
        : null,
      window90d: gt90d
        ? { fetchedDate: gt90d.fetchedDate, latestValue: gt90d.latestValue, delta: gt90d.delta, points: gt90d.points }
        : null,
    },
  };
}

function escapeCsvCell(val) {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function exportTrendsCsv(req, res, next) {
  try {
    const type = ['queries', 'products', 'categories', 'opportunities'].includes(req.query.type)
      ? req.query.type
      : 'queries';
    const singularMap = {
      queries: 'query',
      products: 'product',
      categories: 'category',
      opportunities: 'opportunity',
    };

    const result = await queryTrendList(singularMap[type], {
      ...req.query,
      limit: 500,
    });

    const headers = [
      'date',
      'type',
      'refId',
      'labelRu',
      'labelEn',
      'categoryNameEn',
      'status',
      'estimatedScore',
      'scoreLabel',
      'delta',
      'isEstimated',
      'isMock',
      'source',
      'detailsSummary',
    ];

    const lines = [headers.join(',')];
    for (const item of result.items) {
      const detailsSummary =
        item.details?.explanation ||
        item.details?.reason ||
        (item.details?.reviewsDelta !== undefined
          ? `reviewsDelta=${item.details.reviewsDelta}, price=${item.details.latestPrice}`
          : `pos=${item.details?.earliestPosition ?? ''}->${item.details?.latestPosition ?? ''}`);

      lines.push(
        [
          item.date,
          item.type,
          item.refId,
          item.labelRu,
          item.labelEn,
          item.categoryNameEn,
          item.status,
          item.score === null ? 'insufficient data' : item.score,
          item.scoreLabel,
          item.delta === null ? '' : item.delta,
          item.isEstimated,
          item.isMock,
          item.source,
          detailsSummary,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ozon-${type}-trends.csv"`);
    res.send('\uFEFF' + lines.join('\n'));
  } catch (err) {
    next(err);
  }
}

export async function recomputeTrends(req, res, next) {
  try {
    const { targetDate, lookbackDays = 7 } = req.body || {};
    const summary = await computeAllTrends({
      targetDate,
      lookbackDays: Number(lookbackDays) || 7,
    });
    res.json({
      ok: true,
      isEstimated: true,
      estimateNotice: ESTIMATE_NOTICE,
      ...summary,
    });
  } catch (err) {
    next(err);
  }
}
