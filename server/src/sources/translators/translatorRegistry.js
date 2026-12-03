import { env } from '../../config/env.js';
import { translateWithMyMemory } from './myMemoryAdapter.js';
import { translateWithLibreTranslate } from './libreTranslateAdapter.js';
import { translateWithDictionaryFallback } from './dictionaryFallbackAdapter.js';
import { logger } from '../../utils/logger.js';

const PROVIDERS = {
  mymemory: translateWithMyMemory,
  libretranslate: translateWithLibreTranslate,
  dictionary: translateWithDictionaryFallback,
};

/**
 * Pluggable RU -> EN translator dispatcher with automatic offline fallback.
 */
export async function translateRuToEnRaw(text, preferredProvider = env.translatorProvider) {
  const providerName = PROVIDERS[preferredProvider] ? preferredProvider : 'dictionary';

  if (providerName === 'dictionary') {
    return {
      translatedText: await translateWithDictionaryFallback(text),
      provider: 'dictionary',
    };
  }

  try {
    const translatedText = await PROVIDERS[providerName](text);
    return { translatedText, provider: providerName };
  } catch (err) {
    logger.warn(`Translator "${providerName}" failed, falling back to offline dictionary`, {
      error: err.message,
    });
    return {
      translatedText: await translateWithDictionaryFallback(text),
      provider: 'dictionary-fallback',
    };
  }
}
