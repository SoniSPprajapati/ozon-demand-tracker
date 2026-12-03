import { env } from '../../config/env.js';

/**
 * Self-hosted / configured LibreTranslate adapter.
 */
export async function translateWithLibreTranslate(text) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(env.libreTranslateUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: text,
        source: 'ru',
        target: 'en',
        format: 'text',
        ...(env.libreTranslateApiKey ? { api_key: env.libreTranslateApiKey } : {}),
      }),
    });
    if (!res.ok) {
      throw new Error(`LibreTranslate HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data?.translatedText) {
      throw new Error('LibreTranslate returned empty translatedText');
    }
    return String(data.translatedText).trim();
  } finally {
    clearTimeout(timer);
  }
}
