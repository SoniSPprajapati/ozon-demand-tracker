import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load server/.env first, fallback to workspace root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function toBool(val, fallback) {
  if (val === undefined || val === '') return fallback;
  return String(val).toLowerCase() === 'true';
}

function toInt(val, fallback) {
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  port: toInt(process.env.PORT, 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ozon_demand_tracker',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  // Data-source flags (Live Ozon disabled by default per Option B)
  enableOzonLive: toBool(process.env.ENABLE_OZON_LIVE, false),
  enableGoogleTrends: toBool(process.env.ENABLE_GOOGLE_TRENDS, true),
  enableMockFallback: toBool(process.env.ENABLE_MOCK_FALLBACK, true),
  enableCron: toBool(process.env.ENABLE_CRON, true),
  cronSchedule: process.env.CRON_SCHEDULE || '0 6 * * *',

  // Proxy settings
  proxyUrl: (process.env.PROXY_URL || '').trim(),
  proxyList: (process.env.PROXY_LIST || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),

  // Polite rate-limiting settings
  scraperConcurrency: Math.max(1, toInt(process.env.SCRAPER_CONCURRENCY, 2)),
  scraperMinDelayMs: Math.max(200, toInt(process.env.SCRAPER_MIN_DELAY_MS, 1800)),
  scraperMaxDelayMs: Math.max(500, toInt(process.env.SCRAPER_MAX_DELAY_MS, 3500)),
  scraperMaxRetries: Math.max(0, toInt(process.env.SCRAPER_MAX_RETRIES, 2)),

  // Translator settings
  translatorProvider: (process.env.TRANSLATOR_PROVIDER || 'mymemory').toLowerCase(),
  libreTranslateUrl: process.env.LIBRETRANSLATE_URL || 'http://127.0.0.1:5001/translate',
  libreTranslateApiKey: process.env.LIBRETRANSLATE_API_KEY || '',
  myMemoryEmail: process.env.MYMEMORY_EMAIL || '',
};
