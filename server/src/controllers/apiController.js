import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { Trend } from '../models/Trend.js';
import { RunLog } from '../models/RunLog.js';
import { Translation } from '../models/Translation.js';
import { GoogleTrendDaily } from '../models/GoogleTrendDaily.js';
import { GoogleTrendInterest } from '../models/GoogleTrendInterest.js';
import { getAdapterStatusSummary } from '../sources/ozon/adapterRegistry.js';
import { getOrInitConfig } from '../services/filterService.js';
import { translateTextCached } from '../services/translationService.js';
import { importWordstatCsv, importWordstatRawText, importOzonSellerCsv } from '../services/csvImportService.js';
import { syncGoogleTrendsDaily } from '../services/googleTrendsService.js';
import { computeAllTrends } from '../services/trendCalculator.js';
import { GOOGLE_TRENDS_LABEL } from '../config/constants.js';
import { WORDSTAT_SAMPLE_CSV } from '../sources/csv/wordstatCsvAdapter.js';
import { OZON_SELLER_SAMPLE_CSV } from '../sources/csv/ozonSellerCsvAdapter.js';
import { getSchedulerRuntimeState, triggerWorkerRun } from '../jobs/scheduler.js';
import { logger } from '../utils/logger.js';

export async function getHealth(req, res) {
  res.json({ ok: true, service: 'ozon-demand-tracker-api', timestamp: new Date().toISOString() });
}

export async function getSystemStatus(req, res, next) {
  try {
    const [
      adapters,
      lastRun,
      totalCategories,
      totalQueries,
      totalProducts,
      mockProducts,
      cachedTranslations,
      googleTrendsDailyCount,
      googleTrendsInterestCount,
    ] = await Promise.all([
      getAdapterStatusSummary(),
      RunLog.findOne().sort({ startedAt: -1 }).lean(),
      Category.countDocuments(),
      Query.countDocuments(),
      Product.countDocuments(),
      Product.countDocuments({ isMock: true }),
      Translation.countDocuments(),
      GoogleTrendDaily.countDocuments(),
      GoogleTrendInterest.countDocuments(),
    ]);

    res.json({
      adapters,
      scheduler: getSchedulerRuntimeState(),
      lastRun,
      stats: {
        totalCategories,
        totalQueries,
        totalProducts,
        mockProducts,
        realProducts: totalProducts - mockProducts,
        cachedTranslations,
        googleTrendsDailyCount,
        googleTrendsInterestCount,
      },
      recentLogs: logger.getRecent(15),
    });
  } catch (err) {
    next(err);
  }
}

export async function getConfig(req, res, next) {
  try {
    const config = await getOrInitConfig();
    res.json(config);
  } catch (err) {
    next(err);
  }
}

export async function updateConfig(req, res, next) {
  try {
    const config = await getOrInitConfig();
    const { excludeKeywords, trackedNiches, schedulerSettings, trendWeights } = req.body || {};

    if (Array.isArray(excludeKeywords)) {
      config.excludeKeywords = [...new Set(excludeKeywords.map((s) => String(s).trim()).filter(Boolean))];
    }
    if (Array.isArray(trackedNiches)) {
      config.trackedNiches = [...new Set(trackedNiches.map((s) => String(s).trim()).filter(Boolean))];
    }
    if (schedulerSettings && typeof schedulerSettings === 'object') {
      config.schedulerSettings = { ...config.schedulerSettings.toObject?.(), ...schedulerSettings };
    }
    if (trendWeights && typeof trendWeights === 'object') {
      const currentWeights = config.trendWeights?.toObject?.() || config.trendWeights || {};
      const nextWeights = { ...currentWeights };
      for (const [k, v] of Object.entries(trendWeights)) {
        const num = Number(v);
        if (k in currentWeights && Number.isFinite(num)) {
          nextWeights[k] = num;
        }
      }
      config.trendWeights = nextWeights;
    }
    await config.save();
    res.json(config);
  } catch (err) {
    next(err);
  }
}

export async function listCategories(req, res, next) {
  try {
    const { includeExcluded = 'true', search = '', isMock } = req.query;
    const filter = {};
    if (includeExcluded === 'false') filter.isExcluded = false;
    if (isMock === 'true' || isMock === 'false') filter.isMock = isMock === 'true';
    if (search) {
      filter.$or = [
        { nameRu: new RegExp(search, 'i') },
        { nameEn: new RegExp(search, 'i') },
      ];
    }
    const categories = await Category.find(filter).sort({ level: 1, nameEn: 1 }).lean();
    res.json({ categories });
  } catch (err) {
    next(err);
  }
}

export async function toggleCategoryExclusion(req, res, next) {
  try {
    const { ozonId } = req.params;
    const { isExcluded, priority } = req.body || {};
    const cat = await Category.findOne({ ozonId });
    if (!cat) return res.status(404).json({ error: 'Category not found' });

    if (typeof isExcluded === 'boolean') cat.isExcluded = isExcluded;
    if (priority && ['high', 'medium', 'low'].includes(priority)) cat.priority = priority;
    await cat.save();
    res.json(cat);
  } catch (err) {
    next(err);
  }
}

export async function listQueries(req, res, next) {
  try {
    const { categoryId, search, source, isMock, limit = 100 } = req.query;
    const filter = {};
    if (categoryId) filter.categoryId = categoryId;
    if (source) filter.source = source;
    if (isMock === 'true' || isMock === 'false') filter.isMock = isMock === 'true';
    if (search) {
      filter.$or = [
        { textRu: new RegExp(search, 'i') },
        { textEn: new RegExp(search, 'i') },
      ];
    }
    const queries = await Query.find(filter)
      .sort({ lastSeenAt: -1 })
      .limit(Math.min(500, Number(limit) || 100))
      .lean();
    res.json({ queries });
  } catch (err) {
    next(err);
  }
}

export async function listProducts(req, res, next) {
  try {
    const { categoryId, search, source, isMock, limit = 100 } = req.query;
    const filter = {};
    if (categoryId) filter.categoryId = categoryId;
    if (source) filter.source = source;
    if (isMock === 'true' || isMock === 'false') filter.isMock = isMock === 'true';
    if (search) {
      filter.$or = [
        { titleRu: new RegExp(search, 'i') },
        { titleEn: new RegExp(search, 'i') },
      ];
    }
    const products = await Product.find(filter)
      .sort({ lastSeenAt: -1 })
      .limit(Math.min(500, Number(limit) || 100))
      .lean();
    res.json({ products });
  } catch (err) {
    next(err);
  }
}

export async function triggerWorker(req, res, next) {
  try {
    const { forceMock = false, forceAll = false, days = 7 } = req.body || {};
    const result = await triggerWorkerRun({
      trigger: 'manual',
      forceMock: Boolean(forceMock),
      forceAll: Boolean(forceAll),
      days: Number(days) || 7,
    });
    if (result.alreadyRunning) {
      return res.status(409).json(result);
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function listRuns(req, res, next) {
  try {
    const runs = await RunLog.find().sort({ startedAt: -1 }).limit(30).lean();
    res.json({ runs });
  } catch (err) {
    next(err);
  }
}

export async function uploadWordstatCsv(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, errors: ['No CSV file uploaded (field name: "file").'] });
    }
    const result = await importWordstatCsv(req.file.buffer);
    return res.status(result.statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

export async function importWordstatRaw(req, res, next) {
  try {
    const { rawText, categoryName = '', date } = req.body || {};
    const result = await importWordstatRawText(rawText, { categoryName, date });
    return res.status(result.statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

export async function uploadOzonSellerCsv(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, errors: ['No CSV file uploaded (field name: "file").'] });
    }
    const result = await importOzonSellerCsv(req.file.buffer);
    return res.status(result.statusCode).json(result);
  } catch (err) {
    next(err);
  }
}

export async function downloadSampleTemplate(req, res) {
  const { type } = req.params;
  if (type === 'wordstat') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-wordstat.csv"');
    return res.send('\uFEFF' + WORDSTAT_SAMPLE_CSV);
  }
  if (type === 'ozon-seller') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-ozon-seller.csv"');
    return res.send('\uFEFF' + OZON_SELLER_SAMPLE_CSV);
  }
  return res.status(404).json({ error: 'Unknown template type. Use "wordstat" or "ozon-seller".' });
}

export async function translatePreview(req, res, next) {
  try {
    const { text } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text is required' });
    const result = await translateTextCached(text);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function deleteAllMockData(req, res, next) {
  try {
    const [catRes, qRes, pRes, tRes, rRes] = await Promise.all([
      Category.deleteMany({ isMock: true }),
      Query.deleteMany({ isMock: true }),
      Product.deleteMany({ isMock: true }),
      Trend.deleteMany({ isMock: true }),
      RunLog.deleteMany({ isMock: true }),
    ]);

    const trendSummary = await computeAllTrends();

    res.json({
      ok: true,
      deleted: {
        categories: catRes.deletedCount || 0,
        queries: qRes.deletedCount || 0,
        products: pRes.deletedCount || 0,
        trends: tRes.deletedCount || 0,
        runLogs: rRes.deletedCount || 0,
      },
      trendSummary,
    });
  } catch (err) {
    next(err);
  }
}

export async function syncGoogleTrends(req, res, next) {
  try {
    const { forceRefresh = false } = req.body || {};
    const result = await syncGoogleTrendsDaily({ forceRefresh: Boolean(forceRefresh) });
    res.status(result.rateLimited ? 429 : 200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listGoogleTrendsDaily(req, res, next) {
  try {
    const { date, limit = 30 } = req.query;
    let targetDate = date;
    if (!targetDate) {
      const latest = await GoogleTrendDaily.findOne({}).sort({ date: -1 }).select('date').lean();
      targetDate = latest?.date || new Date().toISOString().slice(0, 10);
    }
    const items = await GoogleTrendDaily.find({ date: targetDate })
      .sort({ createdAt: 1 })
      .limit(Math.min(100, Number(limit) || 30))
      .lean();

    res.json({
      date: targetDate,
      source: 'google_trends',
      isMock: false,
      label: GOOGLE_TRENDS_LABEL,
      items,
    });
  } catch (err) {
    next(err);
  }
}

export async function getGoogleTrendsInterest(req, res, next) {
  try {
    const { keyword } = req.query;
    const filter = keyword ? { keyword } : {};
    const items = await GoogleTrendInterest.find(filter)
      .sort({ fetchedDate: -1 })
      .limit(50)
      .lean();
    res.json({
      source: 'google_trends',
      isMock: false,
      label: GOOGLE_TRENDS_LABEL,
      items,
    });
  } catch (err) {
    next(err);
  }
}
