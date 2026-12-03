import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { Category } from '../models/Category.js';
import { Query } from '../models/Query.js';
import { Product } from '../models/Product.js';
import { Translation } from '../models/Translation.js';
import { Config } from '../models/Config.js';
import { RunLog } from '../models/RunLog.js';
import { fetchOzonAutocomplete } from '../sources/ozon/ozonAutocomplete.js';
import { fetchOzonSearchProducts } from '../sources/ozon/ozonSearchResults.js';
import { fetchOzonCategoryTree } from '../sources/ozon/ozonCategoryTree.js';
import { runScannerJob } from '../services/scannerService.js';
import { importWordstatCsv, importWordstatRawText, importOzonSellerCsv } from '../services/csvImportService.js';
import { translateTextCached } from '../services/translationService.js';
import { WORDSTAT_SAMPLE_CSV, parseWordstatRawText } from '../sources/csv/wordstatCsvAdapter.js';
import { OZON_SELLER_SAMPLE_CSV } from '../sources/csv/ozonSellerCsvAdapter.js';

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/ozon_demand_tracker_phase1_test';

async function runTests() {
  console.log('Connecting to test MongoDB...');
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();

  // 1. Live Ozon adapters must be disabled by default
  const acDisabled = await fetchOzonAutocomplete('крем для лица');
  const srDisabled = await fetchOzonSearchProducts('крем для лица');
  const ctDisabled = await fetchOzonCategoryTree();
  assert.equal(acDisabled.disabled, true, 'ozonAutocomplete should be disabled by default');
  assert.equal(srDisabled.disabled, true, 'ozonSearchResults should be disabled by default');
  assert.equal(ctDisabled.disabled, true, 'ozonCategoryTree should be disabled by default');
  console.log('[PASS] 1. Live Ozon adapters are disabled by default (ENABLE_OZON_LIVE=false).');

  // 2. Run Mock Scanner Job (offline dictionary translator for deterministic test)
  const runLog = await runScannerJob({
    trigger: 'seed',
    forceMock: true,
    forceAll: true,
    days: 7,
    translatorOverride: 'dictionary',
  });
  assert.equal(runLog.status, 'success');
  assert.equal(runLog.isMock, true);
  assert.ok(runLog.counts.categoriesScanned > 0, 'Should scan included categories');
  assert.ok(runLog.counts.skippedExcluded >= 2, 'Should skip keyword-excluded items like dashcam/fitness tracker');

  // Verify every mock row is flagged isMock=true
  const mockQueries = await Query.find({ isMock: true }).lean();
  const nonMockQueries = await Query.find({ isMock: false }).lean();
  assert.ok(mockQueries.length > 0);
  assert.equal(nonMockQueries.length, 0);

  const mockProducts = await Product.find({ isMock: true }).lean();
  assert.ok(mockProducts.length > 0);
  assert.ok(mockProducts.every((p) => p.titleEn && p.titleEn.length > 0), 'Every product must have EN translation');

  // Verify excluded category & excluded keyword filtering
  const clothesCat = await Category.findOne({ ozonId: 'cat-clothes' }).lean();
  assert.equal(clothesCat.isExcluded, true);
  const dashcamProduct = await Product.findOne({ titleRu: /видеорегистратор/i }).lean();
  assert.equal(dashcamProduct, null, 'Dashcam inside Auto category must be filtered out by excludeKeywords');
  console.log('[PASS] 2. Mock scanner persisted multi-day snapshots with isMock=true, RU->EN translations, and 2-level exclusion filters.');

  // 3. Translation caching (second call must hit cache; unknown words return "translation unavailable")
  const phraseKnown = 'крем для лица с ромашкой и мятой';
  const firstTr = await translateTextCached(phraseKnown, {
    providerOverride: 'dictionary',
  });
  const secondTr = await translateTextCached(phraseKnown, {
    providerOverride: 'dictionary',
  });
  assert.equal(firstTr.cached, false);
  assert.equal(secondTr.cached, true);
  assert.equal(firstTr.translatedText, secondTr.translatedText);
  const trCount = await Translation.countDocuments({ sourceText: phraseKnown });
  assert.equal(trCount, 1);

  const unavailTr = await translateTextCached('неизвестноесловодляпроверки', {
    providerOverride: 'dictionary',
  });
  assert.equal(unavailTr.translatedText, 'translation unavailable');
  console.log('[PASS] 3. Translation cache avoids duplicate translations and returns "translation unavailable" for unknown Cyrillic.');

  // 4. CSV import adapters validation & persistence (isMock=false)
  const invalidWordstat = await importWordstatCsv(Buffer.from('wrong_col1,wrong_col2\nfoo,bar'));
  assert.equal(invalidWordstat.ok, false);
  assert.equal(invalidWordstat.statusCode, 400);
  assert.ok(invalidWordstat.errors.length > 0);

  const validWordstat = await importWordstatCsv(Buffer.from(WORDSTAT_SAMPLE_CSV), {
    translatorOverride: 'dictionary',
  });
  assert.equal(validWordstat.ok, true);
  assert.equal(validWordstat.isMock, false);
  assert.equal(validWordstat.importedRows, 4);

  const invalidSeller = await importOzonSellerCsv(Buffer.from('product_id,title,price\n123,Тест,not_a_number'));
  assert.equal(invalidSeller.ok, false);
  assert.equal(invalidSeller.statusCode, 400);

  const validSeller = await importOzonSellerCsv(Buffer.from(OZON_SELLER_SAMPLE_CSV), {
    translatorOverride: 'dictionary',
  });
  assert.equal(validSeller.ok, true);
  assert.equal(validSeller.isMock, false);
  assert.equal(validSeller.importedProducts, 3);

  const realSellerProd = await Product.findOne({ ozonProductId: '88421011' }).lean();
  assert.equal(realSellerProd.isMock, false);
  assert.equal(realSellerProd.source, 'csv_ozon_seller');

  // 5. Raw Wordstat paste converter (tab, NBSP, multi-space, dash + validation errors)
  const badRaw = parseWordstatRawText('крем без числа\n12345');
  assert.equal(badRaw.valid, false);
  assert.equal(badRaw.errors.length, 2);

  const rawPaste = [
    'Что искали со словом «травяной чай»\tПоказы в месяц',
    'травяной чай для сна\t14\u00A0200',
    'травяной чай ромашка   8 100',
    'травяной чай мята — 3 450',
  ].join('\n');
  const rawImportRes = await importWordstatRawText(rawPaste, {
    categoryName: 'Травяные чаи и сборы',
    date: '2026-12-03',
    translatorOverride: 'dictionary',
  });
  assert.equal(rawImportRes.ok, true);
  assert.equal(rawImportRes.isMock, false);
  assert.equal(rawImportRes.importedRows, 3);
  assert.ok(rawImportRes.convertedCsv.includes('травяной чай для сна,14200,'));
  console.log('[PASS] 4 & 5. CSV + raw Wordstat paste conversion, validation, and persistence (isMock=false) passed.');

  // Clean up test DB
  await mongoose.connection.dropDatabase();
  await disconnectDB();
  console.log('\nALL PHASE 1 VERIFICATION CHECKS PASSED.');
}

runTests().catch(async (err) => {
  console.error('Phase 1 verification failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
