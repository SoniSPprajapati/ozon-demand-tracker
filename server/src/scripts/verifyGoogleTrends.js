import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { translateWithDictionaryFallback } from '../sources/translators/dictionaryFallbackAdapter.js';
import { parseTrendingRssXml } from '../sources/googleTrends/googleTrendsAdapter.js';
import { syncGoogleTrendsDaily } from '../services/googleTrendsService.js';
import { computeAllTrends } from '../services/trendCalculator.js';
import { runScannerJob } from '../services/scannerService.js';
import { Trend } from '../models/Trend.js';
import { Product } from '../models/Product.js';
import { GoogleTrendDaily } from '../models/GoogleTrendDaily.js';
import { GoogleTrendInterest } from '../models/GoogleTrendInterest.js';
import { AdapterHealth } from '../models/AdapterHealth.js';
import { Config } from '../models/Config.js';
import { createApp } from '../app.js';
import { GOOGLE_TRENDS_LABEL } from '../config/constants.js';

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/ozon_demand_tracker_gt_test';

async function runTests() {
  console.log('=== Google Trends, Translation Fix, Mock Delete & Real-Only Tests ===\n');

  // 1. Translation fallback returns "translation unavailable" instead of romanization
  const unknownTranslation = await translateWithDictionaryFallback('Собянин космодром неизвестноеслово');
  assert.equal(unknownTranslation, 'translation unavailable');
  const knownTranslation = await translateWithDictionaryFallback('Уход за лицом');
  assert.equal(knownTranslation, 'Face Care');
  console.log('[PASS] 1. Unknown Cyrillic returns "translation unavailable" (no romanized Russian).');

  // 2. RSS XML parser unit check
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss><channel><item>
    <title>крем для лица</title>
    <ht:approx_traffic>200+</ht:approx_traffic>
    <pubDate>Thu, 3 Dec 2026 02:10:00 -0800</pubDate>
    <ht:news_item>
      <ht:news_item_title>Новость</ht:news_item_title>
      <ht:news_item_url>https://example.com/news</ht:news_item_url>
      <ht:news_item_source>TestMedia</ht:news_item_source>
    </ht:news_item>
  </item></channel></rss>`;
  const parsedRss = parseTrendingRssXml(sampleXml);
  assert.equal(parsedRss.length, 1);
  assert.equal(parsedRss[0].titleRu, 'крем для лица');
  assert.equal(parsedRss[0].approxTraffic, '200+');
  assert.equal(parsedRss[0].relatedNewsLinks.length, 1);
  assert.equal(parsedRss[0].isMock, false);
  console.log('[PASS] 2. Google Trends RU RSS XML parser extracts traffic and news links cleanly.');

  // 3. Live Google Trends sync + daily caching + 429 graceful handling
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  await Config.create({
    key: 'default',
    trackedNiches: ['крем для лица'],
    excludeKeywords: ['dashcam'],
  });

  const today = new Date().toISOString().slice(0, 10);
  const firstSync = await syncGoogleTrendsDaily({ date: today, maxCategoryKeywords: 0 });
  const dailyCount = await GoogleTrendDaily.countDocuments({ date: today });
  assert.ok(dailyCount > 0, 'Live Google Trends RU RSS should populate GoogleTrendDaily');

  if (firstSync.rateLimited) {
    const health = await AdapterHealth.findOne({ adapterKey: 'google_trends' }).lean();
    assert.equal(health.status, 'rate_limited');
    assert.ok(health.lastError.includes('429'));
    console.log(`[PASS] 3. Live RSS succeeded (${dailyCount} items); interestOverTime hit 429 and was handled gracefully (AdapterHealth=rate_limited).`);

    // Insert deterministic GoogleTrendInterest records (source='google_trends', isMock=false) for pipeline testing
    await GoogleTrendInterest.create([
      {
        keyword: 'крем для лица',
        keywordEn: 'Face cream',
        window: '7d',
        fetchedDate: today,
        points: [
          { date: '2026-11-27', value: 65, isPartial: false },
          { date: '2026-12-03', value: 83, isPartial: true },
        ],
        latestValue: 83,
        delta: 18,
        source: 'google_trends',
        isMock: false,
        label: GOOGLE_TRENDS_LABEL,
      },
      {
        keyword: 'крем для лица',
        keywordEn: 'Face cream',
        window: '90d',
        fetchedDate: today,
        points: [
          { date: '2026-09-05', value: 42, isPartial: false },
          { date: '2026-12-03', value: 54, isPartial: true },
        ],
        latestValue: 54,
        delta: 12,
        source: 'google_trends',
        isMock: false,
        label: GOOGLE_TRENDS_LABEL,
      },
    ]);
    await computeAllTrends({ targetDate: today });
  } else {
    assert.equal(firstSync.ok, true);
    assert.equal(firstSync.interestSaved, 2);
    const secondSync = await syncGoogleTrendsDaily({ date: today, maxCategoryKeywords: 0 });
    assert.equal(secondSync.dailyCached, true);
    assert.equal(secondSync.interestSaved, 0);
    assert.equal(secondSync.cachedHits, 2);
    console.log(`[PASS] 3. Live Google Trends RU synced (${firstSync.dailySaved} RSS, 2 series) and cached on same-day re-run.`);
  }

  // Verify Trend records carry source='google_trends', isMock=false, and proper label
  const gtTrends = await Trend.find({ source: 'google_trends' }).lean();
  assert.ok(gtTrends.length > 0);
  assert.ok(gtTrends.every((t) => t.isMock === false));
  assert.ok(gtTrends.every((t) => t.scoreLabel === GOOGLE_TRENDS_LABEL));

  // 4. Add mock data, then verify DELETE /api/mock-data deletes mock only and keeps Google Trends
  await runScannerJob({ trigger: 'seed', forceMock: true, forceAll: true, days: 3, translatorOverride: 'dictionary' });
  const mockBefore = await Product.countDocuments({ isMock: true });
  assert.ok(mockBefore > 0);

  const app = createApp();
  await new Promise((resolve, reject) => {
    const srv = app.listen(5097, async () => {
      try {
        const statusRes = await fetch('http://127.0.0.1:5097/api/status').then((r) => r.json());
        assert.ok(['live', 'rate_limited'].includes(statusRes.adapters.googleTrends.status));
        assert.ok(statusRes.stats.googleTrendsDailyCount > 0);

        const nicheRes = await fetch(
          `http://127.0.0.1:5097/api/trends/niches/${encodeURIComponent('крем для лица')}?isMock=false`
        ).then((r) => r.json());
        assert.equal(nicheRes.isMock, false);
        assert.ok(nicheRes.googleTrends.window7d.points.length >= 2);
        assert.ok(nicheRes.googleTrends.window90d.points.length >= 2);
        assert.equal(nicheRes.googleTrends.label, GOOGLE_TRENDS_LABEL);

        const delRes = await fetch('http://127.0.0.1:5097/api/mock-data', { method: 'DELETE' }).then((r) => r.json());
        assert.equal(delRes.ok, true);
        assert.ok(delRes.deleted.products > 0);

        const mockAfter = await Product.countDocuments({ isMock: true });
        const gtAfter = await Trend.countDocuments({ source: 'google_trends' });
        assert.equal(mockAfter, 0, 'All mock products should be deleted');
        assert.ok(gtAfter > 0, 'Real Google Trends records must remain after deleting mock data');

        srv.close(resolve);
      } catch (err) {
        srv.close(() => reject(err));
      }
    });
  });

  console.log('[PASS] 4. Status panel, Real-only niche history, and DELETE /api/mock-data verified.');

  await mongoose.connection.dropDatabase();
  await disconnectDB();
  console.log('\nALL GOOGLE TRENDS & CLEANUP TESTS PASSED.');
}

runTests().catch(async (err) => {
  console.error('Google Trends test failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
