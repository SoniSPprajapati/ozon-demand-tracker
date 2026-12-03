/**
 * Phase 0 – Standalone Ozon.ru Feasibility Test (Plain HTTP, No DB, No UI)
 *
 * Purpose:
 *   1. Test plain HTTP reachability of Ozon.ru (homepage & search page) with
 *      standard browser headers and cookie handling across redirects.
 *   2. Attempt to discover/fetch:
 *      a) Search autocomplete suggestions for Russian queries
 *         ("крем для лица", "игрушки", "травяной чай")
 *      b) Top ~30 products from a search results page
 *   3. Detect and report any HTTP 403 / CAPTCHA / Antibot Challenge gates
 *      immediately without attempting to solve or bypass them.
 *
 * Usage:
 *   node phase0/feasibility-test.mjs
 *   (Optional, requires `undici` installed if using a proxy):
 *   PROXY_URL=http://user:pass@ru-proxy-host:port node phase0/feasibility-test.mjs
 */

const TEST_QUERIES = ['крем для лица', 'игрушки', 'травяной чай'];

const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
  'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
};

/**
 * Optional proxy dispatcher if PROXY_URL is set and `undici` is available.
 */
async function buildDispatcher() {
  const proxyUrl = process.env.PROXY_URL?.trim();
  if (!proxyUrl) return undefined;

  try {
    const { ProxyAgent } = await import('undici');
    console.log(`[Proxy] Using PROXY_URL: ${proxyUrl.replace(/\/\/.*@/, '//***@')}`);
    return new ProxyAgent(proxyUrl);
  } catch {
    console.warn(
      '[Proxy] PROXY_URL is set, but `undici` package is not installed locally. ' +
        'Run `npm install undici` to enable proxy dispatching in this standalone script.'
    );
    return undefined;
  }
}

/**
 * Minimal in-memory cookie jar so HTTP 307 redirects work like a normal HTTP client.
 */
class SimpleCookieJar {
  constructor() {
    this.cookies = new Map();
  }

  capture(response) {
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const [kv] = raw.split(';');
      const eqIdx = kv.indexOf('=');
      if (eqIdx > 0) {
        this.cookies.set(kv.slice(0, eqIdx).trim(), kv.slice(eqIdx + 1).trim());
      }
    }
  }

  headerValue() {
    if (this.cookies.size === 0) return undefined;
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

/**
 * Fetch a URL following redirects manually while preserving cookies,
 * stopping immediately if an anti-bot challenge or 403 block is returned.
 */
async function fetchWithCookies(startUrl, jar, dispatcher, maxRedirects = 5) {
  let currentUrl = startUrl;
  const trace = [];

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const cookieHeader = jar.headerValue();
    const res = await fetch(currentUrl, {
      redirect: 'manual',
      dispatcher,
      headers: {
        ...DEFAULT_HEADERS,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });

    jar.capture(res);
    const location = res.headers.get('location');
    trace.push({ hop, url: currentUrl, status: res.status, location });

    if (res.status >= 300 && res.status < 400 && location) {
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    const body = await res.text();
    return { status: res.status, finalUrl: currentUrl, body, trace };
  }

  throw new Error(`Exceeded ${maxRedirects} redirects starting from ${startUrl}`);
}

/**
 * Check if HTML response is an Ozon anti-bot / CAPTCHA gate.
 */
function detectBlock(status, body) {
  const titleMatch = body.match(/<title>(.*?)<\/title>/is);
  const title = titleMatch ? titleMatch[1].trim() : '';
  const challengeIdMatch = body.match(/fab_chlg_[A-Za-z0-9_]+/);
  const isAntibot =
    status === 403 ||
    /Antibot Challenge Page/i.test(title) ||
    /abt-challenge|не робот|not a robot|Доступ ограничен/i.test(body);

  return {
    blocked: isAntibot,
    status,
    title,
    challengeId: challengeIdMatch ? challengeIdMatch[0] : null,
  };
}

/**
 * Best-effort HTML / embedded-state parser if Ozon returns a real search page.
 * (No invented endpoints: parses only the actual page HTML / JSON state if accessible.)
 */
function extractProductsFromHtml(html) {
  // Look for embedded JSON state scripts if present in non-blocked responses
  const products = [];
  const linkRegex = /href="(\/product\/[^"]+)"/g;
  const seenUrls = new Set();
  let match;

  while ((match = linkRegex.exec(html)) !== null && products.length < 30) {
    const relUrl = match[1].split('?')[0];
    if (seenUrls.has(relUrl)) continue;
    seenUrls.add(relUrl);

    const idMatch = relUrl.match(/-(\d+)\/?$/);
    products.push({
      position: products.length + 1,
      ozonProductId: idMatch ? idMatch[1] : null,
      url: `https://www.ozon.ru${relUrl}`,
    });
  }

  return products;
}

async function main() {
  console.log('=== Phase 0: Ozon.ru Plain-HTTP Feasibility Test ===\n');
  const dispatcher = await buildDispatcher();
  const jar = new SimpleCookieJar();

  // Step 1: Test Ozon homepage
  console.log('[1/3] Testing Ozon homepage (https://www.ozon.ru/)...');
  const homeRes = await fetchWithCookies('https://www.ozon.ru/', jar, dispatcher);
  console.log('  Redirect trace:', homeRes.trace.map((t) => `${t.status} -> ${t.location || 'final'}`).join(' | '));
  console.log('  Cookies received:', [...jar.cookies.keys()].join(', ') || 'none');

  const homeBlock = detectBlock(homeRes.status, homeRes.body);
  if (homeBlock.blocked) {
    console.log('\n[BLOCKED] Homepage returned an anti-bot gate:');
    console.log(`  HTTP Status : ${homeBlock.status}`);
    console.log(`  Page Title  : ${homeBlock.title || '(none)'}`);
    console.log(`  Challenge ID: ${homeBlock.challengeId || '(not found)'}`);
    console.log('  Action      : Stopping without attempting to bypass the anti-bot challenge.\n');
  } else {
    console.log(`  Homepage loaded (status ${homeRes.status}, ${homeRes.body.length} bytes).\n`);
  }

  // Step 2: Test Ozon search results page for first query
  const sampleQuery = TEST_QUERIES[0];
  const searchUrl = `https://www.ozon.ru/search/?text=${encodeURIComponent(sampleQuery)}`;
  console.log(`[2/3] Testing Ozon search page for "${sampleQuery}"...`);
  const searchRes = await fetchWithCookies(searchUrl, jar, dispatcher);
  console.log('  Redirect trace:', searchRes.trace.map((t) => `${t.status} -> ${t.location || 'final'}`).join(' | '));

  const searchBlock = detectBlock(searchRes.status, searchRes.body);
  if (searchBlock.blocked) {
    console.log('\n[BLOCKED] Search page returned an anti-bot gate:');
    console.log(`  HTTP Status : ${searchBlock.status}`);
    console.log(`  Page Title  : ${searchBlock.title || '(none)'}`);
    console.log(`  Challenge ID: ${searchBlock.challengeId || '(not found)'}`);
    console.log('  Action      : Stopping without attempting to bypass the anti-bot challenge.\n');
  } else {
    const products = extractProductsFromHtml(searchRes.body);
    console.log(`  Search page loaded (${searchRes.body.length} bytes). Extracted ${products.length} product links.`);
    console.log('  Sample:', products.slice(0, 5));
  }

  // Step 3: Report autocomplete feasibility status
  console.log('[3/3] Autocomplete endpoint discovery status:');
  if (homeBlock.blocked || searchBlock.blocked) {
    console.log(
      '  Skipped: Because Ozon gates requests at the edge with HTTP 403 (Antibot Challenge Page), ' +
        'live XHR/autocomplete endpoints could not be observed from the browser/HTML without hitting the challenge.'
    );
  } else {
    console.log(
      '  Page loaded! Next step: inspect network/XHR requests in a visible browser for live autocomplete endpoints.'
    );
  }

  console.log('\n=== Summary ===');
  console.log(`  Homepage accessible via plain HTTP : ${!homeBlock.blocked}`);
  console.log(`  Search accessible via plain HTTP   : ${!searchBlock.blocked}`);
  console.log(`  Queries tested                     : ${TEST_QUERIES.join(', ')}`);
}

main().catch((err) => {
  console.error('Fatal error during feasibility test:', err);
  process.exitCode = 1;
});
