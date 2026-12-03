import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { RunLog } from '../models/RunLog.js';
import { DATA_SOURCES } from '../config/constants.js';
import { parseWordstatCsv, parseWordstatRawText } from '../sources/csv/wordstatCsvAdapter.js';
import { parseOzonSellerCsv } from '../sources/csv/ozonSellerCsvAdapter.js';
import { translateTextCached } from './translationService.js';
import { findMatchedExcludeKeyword, getOrInitConfig, isCategoryExcluded } from './filterService.js';
import { computeAllTrends } from './trendCalculator.js';

async function resolveCategoryIdByName(categoryName, source) {
  if (!categoryName) return null;
  const existing = await Category.findOne({
    $or: [
      { nameRu: new RegExp(`^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      { nameEn: new RegExp(`^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    ],
  });
  if (existing) return existing;

  const tr = await translateTextCached(categoryName);
  const slug = categoryName.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, '');
  return Category.create({
    ozonId: `csv-${slug || Date.now()}`,
    nameRu: categoryName,
    nameEn: tr.translatedText,
    parentId: null,
    level: 0,
    path: [categoryName],
    isExcluded: false,
    priority: 'medium',
    source,
    isMock: false,
  });
}

export async function importWordstatCsv(fileBuffer, { translatorOverride } = {}) {
  const parsed = parseWordstatCsv(fileBuffer);
  if (!parsed.partialValid) {
    return { ok: false, statusCode: 400, ...parsed };
  }

  const config = await getOrInitConfig();
  const excludeKeywords = config.excludeKeywords || [];
  const counts = {
    categoriesScanned: 0,
    queriesSaved: 0,
    productsSaved: 0,
    translatedNew: 0,
    translatedCached: 0,
    skippedExcluded: 0,
    blockedRequests: 0,
    errors: parsed.errors.length,
  };

  for (const row of parsed.rows) {
    const catDoc = await resolveCategoryIdByName(row.categoryName, DATA_SOURCES.CSV_WORDSTAT);
    if (catDoc && isCategoryExcluded(catDoc)) {
      counts.skippedExcluded += 1;
      continue;
    }

    const tr = await translateTextCached(row.textRu, { providerOverride: translatorOverride });
    tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);

    if (findMatchedExcludeKeyword({ textRu: row.textRu, textEn: tr.translatedText }, excludeKeywords)) {
      counts.skippedExcluded += 1;
      continue;
    }

    const existing = await Query.findOne({ textRu: row.textRu });
    const entry = {
      date: row.date,
      position: row.position,
      popularityHint: row.shows,
      source: DATA_SOURCES.CSV_WORDSTAT,
      isMock: false,
    };

    if (!existing) {
      await Query.create({
        textRu: row.textRu,
        textEn: tr.translatedText,
        categoryId: catDoc ? catDoc.ozonId : null,
        seedKeyword: row.textRu,
        firstSeenAt: row.date,
        lastSeenAt: row.date,
        source: DATA_SOURCES.CSV_WORDSTAT,
        isMock: false,
        dailyAppearances: [entry],
      });
    } else {
      const byDate = new Map(existing.dailyAppearances.map((a) => [a.date, a]));
      byDate.set(row.date, entry);
      existing.dailyAppearances = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      if (row.date < existing.firstSeenAt) existing.firstSeenAt = row.date;
      if (row.date > existing.lastSeenAt) existing.lastSeenAt = row.date;
      existing.source = DATA_SOURCES.CSV_WORDSTAT;
      existing.isMock = false;
      if (!existing.textEn) existing.textEn = tr.translatedText;
      await existing.save();
    }
    counts.queriesSaved += 1;
  }

  const trendSummary = await computeAllTrends();

  const runLog = await RunLog.create({
    startedAt: new Date(),
    endedAt: new Date(),
    status: parsed.errors.length > 0 ? 'partial' : 'success',
    trigger: 'csv-import',
    adapterUsed: DATA_SOURCES.CSV_WORDSTAT,
    isMock: false,
    counts,
    errorMessages: parsed.errors,
    notes: `Trends recomputed for ${trendSummary.date} (${trendSummary.totalWritten} entries).`,
  });

  return {
    ok: true,
    statusCode: 200,
    adapter: DATA_SOURCES.CSV_WORDSTAT,
    isMock: false,
    importedRows: counts.queriesSaved,
    skippedExcluded: counts.skippedExcluded,
    validationErrors: parsed.errors,
    detectedColumns: parsed.detectedColumns,
    trendSummary,
    runId: runLog._id,
  };
}

export async function importWordstatRawText(
  rawText,
  { categoryName = '', date = new Date().toISOString().slice(0, 10), translatorOverride } = {}
) {
  const parsed = parseWordstatRawText(rawText, { categoryName, date });
  if (!parsed.valid) {
    return {
      ok: false,
      statusCode: 400,
      errors: parsed.errors,
      expectedFormat:
        'One query + count per line (copied from wordstat.yandex.ru), e.g. "крем для лица\\t18 400" or "травяной чай 12900".',
      previewRows: parsed.rows,
    };
  }

  const imported = await importWordstatCsv(Buffer.from(parsed.csvText, 'utf8'), {
    translatorOverride,
  });
  return {
    ...imported,
    convertedCsv: parsed.csvText,
  };
}

export async function importOzonSellerCsv(fileBuffer, { translatorOverride } = {}) {
  const parsed = parseOzonSellerCsv(fileBuffer);
  if (!parsed.partialValid) {
    return { ok: false, statusCode: 400, ...parsed };
  }

  const config = await getOrInitConfig();
  const excludeKeywords = config.excludeKeywords || [];
  const counts = {
    categoriesScanned: 0,
    queriesSaved: 0,
    productsSaved: 0,
    translatedNew: 0,
    translatedCached: 0,
    skippedExcluded: 0,
    blockedRequests: 0,
    errors: parsed.errors.length,
  };

  for (const row of parsed.rows) {
    const catDoc = await resolveCategoryIdByName(row.categoryName, DATA_SOURCES.CSV_OZON_SELLER);
    if (catDoc && isCategoryExcluded(catDoc)) {
      counts.skippedExcluded += 1;
      continue;
    }

    const tr = await translateTextCached(row.titleRu, { providerOverride: translatorOverride });
    tr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);

    if (findMatchedExcludeKeyword({ textRu: row.titleRu, textEn: tr.translatedText }, excludeKeywords)) {
      counts.skippedExcluded += 1;
      continue;
    }

    const existing = await Product.findOne({ ozonProductId: row.ozonProductId });
    const snap = {
      date: row.date,
      position: row.position,
      price: row.price,
      rating: row.rating,
      reviewsCount: row.reviewsCount,
      source: DATA_SOURCES.CSV_OZON_SELLER,
      isMock: false,
    };

    if (!existing) {
      await Product.create({
        ozonProductId: row.ozonProductId,
        titleRu: row.titleRu,
        titleEn: tr.translatedText,
        categoryId: catDoc ? catDoc.ozonId : null,
        url: row.url,
        imageUrl: '',
        lastSeenAt: row.date,
        source: DATA_SOURCES.CSV_OZON_SELLER,
        isMock: false,
        dailySnapshots: [snap],
      });
    } else {
      const byDate = new Map(existing.dailySnapshots.map((s) => [s.date, s]));
      byDate.set(row.date, snap);
      existing.dailySnapshots = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
      if (row.date > existing.lastSeenAt) existing.lastSeenAt = row.date;
      existing.source = DATA_SOURCES.CSV_OZON_SELLER;
      existing.isMock = false;
      if (!existing.titleEn) existing.titleEn = tr.translatedText;
      await existing.save();
    }
    counts.productsSaved += 1;

    // Also save query if included in Seller CSV
    if (row.queryRu) {
      const qTr = await translateTextCached(row.queryRu, { providerOverride: translatorOverride });
      qTr.cached ? (counts.translatedCached += 1) : (counts.translatedNew += 1);
      if (!findMatchedExcludeKeyword({ textRu: row.queryRu, textEn: qTr.translatedText }, excludeKeywords)) {
        const existingQ = await Query.findOne({ textRu: row.queryRu });
        const app = {
          date: row.date,
          position: row.position,
          popularityHint: null,
          source: DATA_SOURCES.CSV_OZON_SELLER,
          isMock: false,
        };
        if (!existingQ) {
          await Query.create({
            textRu: row.queryRu,
            textEn: qTr.translatedText,
            categoryId: catDoc ? catDoc.ozonId : null,
            seedKeyword: row.queryRu,
            firstSeenAt: row.date,
            lastSeenAt: row.date,
            source: DATA_SOURCES.CSV_OZON_SELLER,
            isMock: false,
            dailyAppearances: [app],
          });
        } else {
          const byDateQ = new Map(existingQ.dailyAppearances.map((a) => [a.date, a]));
          byDateQ.set(row.date, app);
          existingQ.dailyAppearances = [...byDateQ.values()].sort((a, b) => a.date.localeCompare(b.date));
          existingQ.source = DATA_SOURCES.CSV_OZON_SELLER;
          existingQ.isMock = false;
          await existingQ.save();
        }
        counts.queriesSaved += 1;
      }
    }
  }

  const trendSummary = await computeAllTrends();

  const runLog = await RunLog.create({
    startedAt: new Date(),
    endedAt: new Date(),
    status: parsed.errors.length > 0 ? 'partial' : 'success',
    trigger: 'csv-import',
    adapterUsed: DATA_SOURCES.CSV_OZON_SELLER,
    isMock: false,
    counts,
    errorMessages: parsed.errors,
    notes: `Trends recomputed for ${trendSummary.date} (${trendSummary.totalWritten} entries).`,
  });

  return {
    ok: true,
    statusCode: 200,
    adapter: DATA_SOURCES.CSV_OZON_SELLER,
    isMock: false,
    importedProducts: counts.productsSaved,
    importedQueries: counts.queriesSaved,
    skippedExcluded: counts.skippedExcluded,
    validationErrors: parsed.errors,
    detectedColumns: parsed.detectedColumns,
    trendSummary,
    runId: runLog._id,
  };
}
