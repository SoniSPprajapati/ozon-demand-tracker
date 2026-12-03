import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { DEFAULT_TREND_WEIGHTS } from '../config/constants.js';
import {
  scoreQuery,
  scoreProduct,
  scoreCategoryHeat,
  scoreOpportunity,
  computeAllTrends,
} from '../services/trendCalculator.js';
import { runScannerJob } from '../services/scannerService.js';
import { importWordstatCsv } from '../services/csvImportService.js';
import { Trend } from '../models/Trend.js';
import { Config } from '../models/Config.js';
import { createApp } from '../app.js';

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/ozon_demand_tracker_phase2_test';

async function runTests() {
  console.log('=== Phase 2: Hand-Checkable Math & Integration Tests ===\n');

  // ------------------------------------------------------------------
  // 1. Hand-checkable Query Math + Missing Days
  // ------------------------------------------------------------------
  // Query appears on 2026-11-27 (pos 6) and 2026-12-03 (pos 2) -> 5 missing days in between.
  // window=7, firstSeenAt='2026-11-27' (age = 6 <= 7 -> isNew=true)
  // Expected:
  //   rankImprovement = 6 - 2 = 4
  //   consistency = 2 / 7
  //   score = 5.0*4 + 1.5*(2/7*10) + 2.0*(1*10) + 0 = 20 + 4.2857 + 20 = 44.3
  const qMock = {
    textRu: 'крем с церамидами',
    firstSeenAt: '2026-11-27',
    source: 'mock',
    isMock: true,
    dailyAppearances: [
      { date: '2026-11-27', position: 6, source: 'mock', isMock: true },
      { date: '2026-12-03', position: 2, source: 'mock', isMock: true },
    ],
  };
  const qRes = scoreQuery(qMock, DEFAULT_TREND_WEIGHTS, { targetDate: '2026-12-03', lookbackDays: 7 });
  assert.equal(qRes.status, 'computed');
  assert.equal(qRes.isEstimated, true);
  assert.equal(qRes.isMock, true);
  assert.equal(qRes.delta, 4);
  assert.equal(qRes.details.missingDays, 5);
  assert.equal(qRes.score, 44.3);
  console.log(`[PASS] 1. Hand-checked Query score with missing days: ${qRes.score} (delta=+${qRes.delta}, missingDays=${qRes.details.missingDays})`);

  // ------------------------------------------------------------------
  // 2. Edge case: < 2 days of data => "insufficient data"
  // ------------------------------------------------------------------
  const qSingleDay = {
    textRu: 'новый запрос',
    firstSeenAt: '2026-12-03',
    source: 'csv_wordstat',
    isMock: false,
    dailyAppearances: [{ date: '2026-12-03', position: 1, popularityHint: 500, source: 'csv_wordstat', isMock: false }],
  };
  const qSingleRes = scoreQuery(qSingleDay, DEFAULT_TREND_WEIGHTS, { targetDate: '2026-12-03' });
  assert.equal(qSingleRes.status, 'insufficient_data');
  assert.equal(qSingleRes.score, null);
  assert.equal(qSingleRes.details.reason, 'insufficient data');
  console.log('[PASS] 2. < 2 days of data returns status="insufficient_data" and score=null.');

  // ------------------------------------------------------------------
  // 3. Hand-checkable Bounded Product Math + Low Confidence Threshold
  // ------------------------------------------------------------------
  // 3a. Product below minReviewsForGrowth (0 -> 10 reviews < 20) => low_confidence!
  const pLowBase = {
    ozonProductId: '998',
    titleRu: 'Новый товар мало отзывов',
    source: 'csv_ozon_seller',
    isMock: false,
    sellerName: 'NewSeller',
    dailySnapshots: [
      { date: '2026-12-01', position: 5, price: 500, rating: 4.8, reviewsCount: 0 },
      { date: '2026-12-03', position: 2, price: 500, rating: 4.8, reviewsCount: 10 },
    ],
  };
  const pLowRes = scoreProduct(pLowBase, DEFAULT_TREND_WEIGHTS, { targetDate: '2026-12-03' });
  assert.equal(pLowRes.status, 'low_confidence');
  assert.equal(pLowRes.lowConfidence, true);
  assert.equal(pLowRes.score, null);
  assert.equal(pLowRes.details.reviewsGrowthPct, null);
  console.log('[PASS] 3a. Product below minReviewsForGrowth (0 < 20) returns status="low_confidence", lowConfidence=true, and null growth %.');

  // 3b. Query below minShowsForGrowth (40 < 100) => low_confidence!
  const qLowShows = {
    textRu: 'редкий запрос',
    firstSeenAt: '2026-12-01',
    source: 'csv_wordstat',
    isMock: false,
    dailyAppearances: [
      { date: '2026-12-01', position: 5, popularityHint: 40, source: 'csv_wordstat', isMock: false },
      { date: '2026-12-03', position: 2, popularityHint: 120, source: 'csv_wordstat', isMock: false },
    ],
  };
  const qLowRes = scoreQuery(qLowShows, DEFAULT_TREND_WEIGHTS, { targetDate: '2026-12-03' });
  assert.equal(qLowRes.status, 'low_confidence');
  assert.equal(qLowRes.lowConfidence, true);
  assert.equal(qLowRes.score, null);
  console.log('[PASS] 3b. Wordstat query below minShowsForGrowth (40 < 100) returns status="low_confidence".');

  // 3c. Product at/above minReviewsForGrowth (20 -> 30 reviews in 2 days) => bounded 0-100 score!
  //   reviewsDelta = 10, reviewsPerDay = 5, reviewsGrowthPct = 50
  //   rankImprovement = 5 - 2 = 3, ratingBonus = (4.8 - 4.0)*10 = 8
  //   score = 3.0*5 + 0.25*50 + 4.0*3 + 1.5*8 = 15 + 12.5 + 12 + 12 = 51.5
  const pAbove = {
    ozonProductId: '999',
    titleRu: 'Тест товар',
    source: 'csv_ozon_seller',
    isMock: false,
    sellerName: 'NewSeller',
    dailySnapshots: [
      { date: '2026-12-01', position: 5, price: 500, rating: 4.8, reviewsCount: 20 },
      { date: '2026-12-03', position: 2, price: 500, rating: 4.8, reviewsCount: 30 },
    ],
  };
  const pRes = scoreProduct(pAbove, DEFAULT_TREND_WEIGHTS, { targetDate: '2026-12-03' });
  assert.equal(pRes.status, 'computed');
  assert.equal(pRes.lowConfidence, false);
  assert.equal(pRes.isMock, false);
  assert.equal(pRes.details.reviewsGrowthPct, 50);
  assert.equal(pRes.score, 51.5);
  assert.ok(pRes.score >= 0 && pRes.score <= 100);
  console.log(`[PASS] 3c. Hand-checked bounded Product score (0-100): ${pRes.score}`);

  // ------------------------------------------------------------------
  // 4. Hand-checkable Category Heat & Opportunity (Low vs High Competition)
  // ------------------------------------------------------------------
  const lowCompCat = { ozonId: 'cat-low', nameRu: 'Травы', isMock: false };
  const heatLow = scoreCategoryHeat(lowCompCat, [qRes], [pRes], DEFAULT_TREND_WEIGHTS);
  // avgQ = 44.3, avgP = 51.5, breadth = 2 -> 0.45*44.3 + 0.45*51.5 + 2.5*2 = 19.935 + 23.175 + 5 = 48.1
  assert.equal(heatLow.score, 48.1);
  assert.ok(heatLow.score >= 0 && heatLow.score <= 100);

  const lowCompProd = { ...pRes, details: { ...pRes.details, latestReviews: 15, latestPosition: 1, sellerName: 'A' } };
  const highCompProd = { ...pRes, details: { ...pRes.details, latestReviews: 2500, latestPosition: 1, sellerName: 'Giant' } };

  const oppLow = scoreOpportunity(lowCompCat, heatLow, [lowCompProd], DEFAULT_TREND_WEIGHTS);
  const oppHigh = scoreOpportunity(lowCompCat, heatLow, [highCompProd], DEFAULT_TREND_WEIGHTS);
  assert.ok(oppLow.score > oppHigh.score, `Low competition (${oppLow.score}) must outrank entrenched competition (${oppHigh.score})`);
  console.log(`[PASS] 4. Opportunity score differentiates low competition (${oppLow.score}) vs entrenched competition (${oppHigh.score}).`);

  // ------------------------------------------------------------------
  // 5. MongoDB Integration: Scanner hook + Config weights + CSV import hook + API export
  // ------------------------------------------------------------------
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  const runLog = await runScannerJob({
    trigger: 'seed',
    forceMock: true,
    forceAll: true,
    days: 7,
    translatorOverride: 'dictionary',
  });
  assert.ok(runLog.notes.includes('Trends computed'), 'Scanner job should trigger trend calculation');

  const mockTrendCount = await Trend.countDocuments({ isMock: true });
  assert.ok(mockTrendCount > 0, 'Trends from mock scanner must preserve isMock=true');

  // Test CSV import hook with 2 days of real Wordstat data (isMock=false)
  const csv2Days = [
    'phrase,shows,category,date',
    'натуральный скраб для тела,5000,Уход за лицом,2026-12-01',
    'натуральный скраб для тела,9000,Уход за лицом,2026-12-03',
  ].join('\n');
  const csvRes = await importWordstatCsv(Buffer.from(csv2Days), { translatorOverride: 'dictionary' });
  assert.equal(csvRes.ok, true);
  assert.ok(csvRes.trendSummary.totalWritten > 0);

  const realQueryTrend = await Trend.findOne({ type: 'query', refId: 'натуральный скраб для тела' }).lean();
  assert.equal(realQueryTrend.status, 'computed');
  assert.equal(realQueryTrend.isMock, false);
  assert.equal(realQueryTrend.isEstimated, true);

  // Test weight tuning via Config changes computed score
  const cfg = await Config.findOne({ key: 'default' });
  cfg.trendWeights.queryFreshness = 10.0;
  await cfg.save();
  await computeAllTrends({ targetDate: realQueryTrend.date });
  const updatedTrend = await Trend.findOne({ type: 'query', refId: 'натуральный скраб для тела' }).lean();
  assert.ok(updatedTrend.score > realQueryTrend.score, 'Updating Config.trendWeights must affect recomputed scores');

  // Smoke-test Phase 2 Express endpoints (including CSV export)
  const app = createApp();
  await new Promise((resolve, reject) => {
    const srv = app.listen(5098, async () => {
      try {
        const overview = await fetch('http://127.0.0.1:5098/api/trends/overview').then((r) => r.json());
        assert.equal(overview.isEstimated, true);
        assert.equal(overview.hasMockData, true);
        assert.ok(overview.topRisingQueries.length > 0);
        assert.ok(overview.topOpportunities.length > 0);

        const niche = await fetch(
          `http://127.0.0.1:5098/api/trends/niches/${encodeURIComponent('крем для лица')}`
        ).then((r) => r.json());
        assert.equal(niche.status, 'computed');
        assert.ok(niche.history.length >= 2);

        const csvText = await fetch('http://127.0.0.1:5098/api/trends/export?type=opportunities').then((r) =>
          r.text()
        );
        assert.ok(csvText.includes('estimatedScore') && csvText.includes('isMock'));

        srv.close(resolve);
      } catch (err) {
        srv.close(() => reject(err));
      }
    });
  });

  console.log('[PASS] 5. MongoDB hooks, Config weight tuning, and Phase 2 HTTP + CSV export endpoints passed.');

  await mongoose.connection.dropDatabase();
  await disconnectDB();
  console.log('\nALL PHASE 2 VERIFICATION CHECKS PASSED.');
}

runTests().catch(async (err) => {
  console.error('Phase 2 verification failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
