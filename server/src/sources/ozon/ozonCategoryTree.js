import { env } from '../../config/env.js';
import { DATA_SOURCES } from '../../config/constants.js';
import { politeOzonGet } from './ozonHttpClient.js';

/**
 * Live Ozon Category Tree Adapter.
 * Disabled by default (ENABLE_OZON_LIVE=false).
 */
export async function fetchOzonCategoryTree() {
  if (!env.enableOzonLive) {
    return {
      disabled: true,
      source: DATA_SOURCES.OZON_LIVE,
      categories: [],
      message: 'Live Ozon category tree adapter is disabled (ENABLE_OZON_LIVE=false).',
    };
  }

  const res = await politeOzonGet('https://www.ozon.ru/category/');
  const categories = [];
  const seen = new Set();
  const catRegex = /href="(\/category\/([a-z0-9-]+-(\d+))\/?)"[^>]*>([^<]{2,80})</gi;
  let match;

  while ((match = catRegex.exec(res.body)) !== null && categories.length < 150) {
    const ozonId = match[3];
    const nameRu = match[4].trim();
    if (!ozonId || !nameRu || seen.has(ozonId)) continue;
    seen.add(ozonId);

    categories.push({
      ozonId,
      nameRu,
      parentId: null,
      level: 0,
      path: [nameRu],
      source: DATA_SOURCES.OZON_LIVE,
      isMock: false,
    });
  }

  return {
    disabled: false,
    source: DATA_SOURCES.OZON_LIVE,
    categories,
  };
}
