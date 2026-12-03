import { env } from '../../config/env.js';
import { DATA_SOURCES } from '../../config/constants.js';
import { politeOzonGet } from './ozonHttpClient.js';

/**
 * Live Ozon Autocomplete Adapter.
 * Disabled by default (ENABLE_OZON_LIVE=false).
 * Ready to connect to a verified Russian proxy + observed endpoint when available.
 */
export async function fetchOzonAutocomplete(seedKeyword) {
  if (!env.enableOzonLive) {
    return {
      disabled: true,
      source: DATA_SOURCES.OZON_LIVE,
      suggestions: [],
      message: 'Live Ozon autocomplete is disabled (ENABLE_OZON_LIVE=false).',
    };
  }

  // Note: Phase 0 confirmed plain HTTP to ozon.ru is gated by 403 Antibot Challenge
  // without a verified RU session/proxy. We query the search page politely and
  // extract only if unblocked; never invent or bypass gates.
  const searchUrl = `https://www.ozon.ru/search/?text=${encodeURIComponent(seedKeyword)}`;
  const res = await politeOzonGet(searchUrl);

  // Extract related query phrases if present in unblocked HTML
  const suggestions = [];
  const seen = new Set();
  const regex = /href="\/search\/\?text=([^"&]+)[^"]*"[^>]*>([^<]{2,80})</g;
  let match;
  while ((match = regex.exec(res.body)) !== null && suggestions.length < 15) {
    const textRu = decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
    if (!textRu || seen.has(textRu)) continue;
    seen.add(textRu);
    suggestions.push({
      textRu,
      position: suggestions.length + 1,
      seedKeyword,
      source: DATA_SOURCES.OZON_LIVE,
      isMock: false,
    });
  }

  return {
    disabled: false,
    source: DATA_SOURCES.OZON_LIVE,
    suggestions,
  };
}
