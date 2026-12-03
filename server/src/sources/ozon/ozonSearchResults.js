import { env } from '../../config/env.js';
import { DATA_SOURCES } from '../../config/constants.js';
import { politeOzonGet } from './ozonHttpClient.js';

/**
 * Live Ozon Search / Category Product Snapshot Adapter.
 * Disabled by default (ENABLE_OZON_LIVE=false).
 */
export async function fetchOzonSearchProducts(queryOrUrl, limit = 35) {
  if (!env.enableOzonLive) {
    return {
      disabled: true,
      source: DATA_SOURCES.OZON_LIVE,
      products: [],
      message: 'Live Ozon search adapter is disabled (ENABLE_OZON_LIVE=false).',
    };
  }

  const targetUrl = queryOrUrl.startsWith('http')
    ? queryOrUrl
    : `https://www.ozon.ru/search/?text=${encodeURIComponent(queryOrUrl)}`;

  const res = await politeOzonGet(targetUrl);
  const products = [];
  const seen = new Set();
  const linkRegex = /href="(\/product\/[^"]+)"/g;
  let match;

  while ((match = linkRegex.exec(res.body)) !== null && products.length < limit) {
    const relUrl = match[1].split('?')[0];
    if (seen.has(relUrl)) continue;
    seen.add(relUrl);
    const idMatch = relUrl.match(/-(\d+)\/?$/);
    if (!idMatch) continue;

    products.push({
      ozonProductId: idMatch[1],
      titleRu: relUrl.replace(/^\/product\//, '').replace(/-\d+\/?$/, '').replace(/-/g, ' '),
      url: `https://www.ozon.ru${relUrl}`,
      imageUrl: '',
      price: 0,
      rating: 0,
      reviewsCount: 0,
      position: products.length + 1,
      source: DATA_SOURCES.OZON_LIVE,
      isMock: false,
    });
  }

  return {
    disabled: false,
    source: DATA_SOURCES.OZON_LIVE,
    products,
  };
}
