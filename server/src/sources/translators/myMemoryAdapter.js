import { env } from '../../config/env.js';

/**
 * Free MyMemory Translation API adapter (no API key required for light usage).
 * https://mymemory.translated.net/doc/spec.php
 */
export async function translateWithMyMemory(text) {
  const url = new URL('https://api.mymemory.translated.net/get');
  url.searchParams.set('q', text);
  url.searchParams.set('langpair', 'ru|en');
  if (env.myMemoryEmail) {
    url.searchParams.set('de', env.myMemoryEmail);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`MyMemory HTTP ${res.status}`);
    }
    const data = await res.json();
    const out = data?.responseData?.translatedText;
    if (!out || data?.responseStatus === 429) {
      throw new Error(`MyMemory failed: status=${data?.responseStatus}`);
    }
    return out.trim();
  } finally {
    clearTimeout(timer);
  }
}
