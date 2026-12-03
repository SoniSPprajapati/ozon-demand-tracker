import { Config } from '../models/Config.js';
import {
  DEFAULT_EXCLUDED_CATEGORY_NAMES,
  DEFAULT_EXCLUDE_KEYWORDS,
  DEFAULT_SCHEDULER_SETTINGS,
  DEFAULT_TRACKED_NICHES,
  DEFAULT_TREND_WEIGHTS,
} from '../config/constants.js';

/**
 * Ensures the singleton 'default' Config document exists in MongoDB.
 */
export async function getOrInitConfig() {
  let config = await Config.findOne({ key: 'default' });
  if (!config) {
    config = await Config.create({
      key: 'default',
      excludeKeywords: DEFAULT_EXCLUDE_KEYWORDS,
      trackedNiches: DEFAULT_TRACKED_NICHES,
      schedulerSettings: DEFAULT_SCHEDULER_SETTINGS,
      trendWeights: DEFAULT_TREND_WEIGHTS,
      activeMode: 'mock',
    });
  } else if (!config.trendWeights || Object.keys(config.trendWeights.toObject?.() || config.trendWeights).length === 0) {
    config.trendWeights = DEFAULT_TREND_WEIGHTS;
    await config.save();
  }
  return config;
}

/**
 * Level 1 exclusion: category-level flag or default excluded category names.
 */
export function isCategoryExcluded(categoryDoc) {
  if (!categoryDoc) return false;
  if (categoryDoc.isExcluded) return true;
  const ru = (categoryDoc.nameRu || '').toLowerCase();
  const en = (categoryDoc.nameEn || '').toLowerCase();
  return DEFAULT_EXCLUDED_CATEGORY_NAMES.some((ex) => {
    const needle = ex.toLowerCase();
    return ru === needle || en === needle;
  });
}

/**
 * Level 2 exclusion: keyword filter checked against both RU and EN text.
 * Catches electronics-like items (e.g. dashcam, fitness tracker) inside included categories.
 */
export function findMatchedExcludeKeyword({ textRu = '', textEn = '' }, excludeKeywords = []) {
  const haystack = `${textRu} ${textEn}`.toLowerCase();
  for (const kw of excludeKeywords) {
    const clean = String(kw || '').trim().toLowerCase();
    if (!clean) continue;
    if (haystack.includes(clean)) {
      return kw;
    }
  }
  return null;
}
