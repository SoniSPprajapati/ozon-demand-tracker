import { Translation } from '../models/Translation.js';
import { translateRuToEnRaw } from '../sources/translators/translatorRegistry.js';

const LANG_PAIR = 'ru->en';

/**
 * Translates Russian text to English using MongoDB cache so identical strings
 * are never translated twice.
 */
export async function translateTextCached(sourceText, { providerOverride } = {}) {
  const clean = String(sourceText || '').trim();
  if (!clean) {
    return { translatedText: '', cached: true, provider: 'none' };
  }

  // If string contains no Cyrillic, return as-is
  if (!/[а-яё]/i.test(clean)) {
    return { translatedText: clean, cached: true, provider: 'passthrough' };
  }

  const existing = await Translation.findOne({ sourceText: clean, lang: LANG_PAIR }).lean();
  if (existing) {
    return {
      translatedText: existing.translatedText,
      cached: true,
      provider: existing.provider,
    };
  }

  const { translatedText, provider } = await translateRuToEnRaw(clean, providerOverride);

  // Do not permanently cache "translation unavailable" so later live runs can retry
  if (translatedText && translatedText !== 'translation unavailable') {
    try {
      await Translation.updateOne(
        { sourceText: clean, lang: LANG_PAIR },
        { $setOnInsert: { sourceText: clean, lang: LANG_PAIR, translatedText, provider } },
        { upsert: true }
      );
    } catch (err) {
      // Ignore duplicate key race if two concurrent tasks translated the same phrase
      if (err?.code !== 11000) throw err;
    }
  }

  return { translatedText, cached: false, provider };
}
