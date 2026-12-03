import { env } from '../../config/env.js';
import { getConfiguredProxies, maskProxyUrl } from '../../utils/proxy.js';
import { AdapterHealth } from '../../models/AdapterHealth.js';
import { DATA_SOURCES, GOOGLE_TRENDS_LABEL } from '../../config/constants.js';
import { fetchOzonAutocomplete } from './ozonAutocomplete.js';
import { fetchOzonSearchProducts } from './ozonSearchResults.js';
import { fetchOzonCategoryTree } from './ozonCategoryTree.js';
import {
  getMockCategoryTree,
  getMockAutocompleteForTarget,
  getMockProductsForTarget,
} from './mockOzonAdapter.js';

/**
 * Unified Adapter Registry so services never hardcode scraping details.
 */
export async function getAdapterStatusSummary() {
  const proxies = getConfiguredProxies();
  const gtHealth = await AdapterHealth.findOne({ adapterKey: DATA_SOURCES.GOOGLE_TRENDS }).lean();

  let gtStatus = env.enableGoogleTrends ? gtHealth?.status || 'ready' : 'disabled';
  if (!env.enableGoogleTrends) gtStatus = 'disabled';

  return {
    googleTrends: {
      name: 'Google Trends (geo=RU, hl=ru)',
      enabled: env.enableGoogleTrends,
      status: gtStatus, // live | ready | disabled | rate_limited | error
      mode: 'live',
      isMock: false,
      label: GOOGLE_TRENDS_LABEL,
      lastCheckedAt: gtHealth?.lastCheckedAt || null,
      lastSuccessAt: gtHealth?.lastSuccessAt || null,
      lastError: gtHealth?.lastError || '',
      note:
        gtStatus === 'rate_limited'
          ? `Rate limited (429): ${gtHealth?.lastError}`
          : gtStatus === 'error'
            ? `Last sync error: ${gtHealth?.lastError}`
            : 'Free RU daily RSS + 7d/90d interest-over-time (0-100 relative index, cached daily).',
    },
    ozonLive: {
      name: 'Ozon Live Scraper Adapter',
      enabled: env.enableOzonLive,
      status: env.enableOzonLive ? 'enabled' : 'disabled',
      mode: 'live',
      proxyConfigured: proxies.length > 0,
      proxyCount: proxies.length,
      proxiesMasked: proxies.map(maskProxyUrl),
      note: env.enableOzonLive
        ? 'Live adapter enabled. Stops immediately on 403/captcha without bypassing.'
        : 'Disabled by default (ENABLE_OZON_LIVE=false) due to Ozon 403 Antibot Challenge on direct HTTP. Ready for a working Russian proxy.',
    },
    csvImport: {
      name: 'CSV Import Adapters (Wordstat & Ozon Seller)',
      enabled: true,
      status: 'ready',
      mode: 'csv',
      supportedFormats: ['yandex_wordstat_csv', 'ozon_seller_analytics_csv'],
      note: 'Real non-mock data imported via validated CSV/TSV uploads. (Yandex Cloud Wordstat API is paid per-request; CSV remains the free path.)',
    },
    mock: {
      name: 'Mock Ozon Data Adapter',
      enabled: env.enableMockFallback,
      status: env.enableMockFallback ? 'active' : 'disabled',
      mode: 'mock',
      note: 'Simulated data flagged isMock=true with a MOCK DATA badge. Can be deleted anytime in Settings.',
    },
    translator: {
      name: 'Pluggable RU->EN Translator',
      provider: env.translatorProvider,
      cacheEnabled: true,
      note: 'Translations are cached in MongoDB. Unrecognized Russian words show "translation unavailable" instead of romanization.',
    },
  };
}

export function getActiveCollectionAdapters({ forceMock = false } = {}) {
  if (!forceMock && env.enableOzonLive) {
    return {
      mode: 'live',
      isMock: false,
      fetchCategoryTree: fetchOzonCategoryTree,
      fetchAutocomplete: (seed) => fetchOzonAutocomplete(seed),
      fetchProducts: (queryOrUrl, limit) => fetchOzonSearchProducts(queryOrUrl, limit),
    };
  }

  return {
    mode: 'mock',
    isMock: true,
    fetchCategoryTree: async () => ({ disabled: false, categories: getMockCategoryTree() }),
    fetchAutocomplete: async ({ categoryId, seedKeyword, days, endDate }) => ({
      disabled: false,
      suggestions: getMockAutocompleteForTarget({ categoryId, seedKeyword, days, endDate }),
    }),
    fetchProducts: async ({ categoryId, nicheKeyword, days, endDate }) => ({
      disabled: false,
      products: getMockProductsForTarget({ categoryId, nicheKeyword, days, endDate }),
    }),
  };
}
